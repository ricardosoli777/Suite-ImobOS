$ErrorActionPreference = "Stop"
$remoteName = "ofertaativa-r2"
$bucketPrefix = "ofertaativa/ofertaativa-backups"

if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
    throw "Cliente ssh nao encontrado no PATH"
}

$VpsHost = Read-Host "Host ou IP da VPS"
$Endpoint = Read-Host "Endpoint S3 R2 (sem o nome do bucket)"
$accessKeyId = Read-Host "Novo R2 Access Key ID"
$secretSecure = Read-Host "Novo R2 Secret Access Key" -AsSecureString
$secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secretSecure)

try {
    $secretPlain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
    if ([string]::IsNullOrWhiteSpace($accessKeyId) -or [string]::IsNullOrWhiteSpace($secretPlain)) {
        throw "Credenciais vazias recusadas"
    }

    $configuration = @"
[$remoteName]
type = s3
provider = Cloudflare
env_auth = false
access_key_id = $accessKeyId
secret_access_key = $secretPlain
endpoint = $Endpoint
acl = private
"@
    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($configuration))

    $remoteScript = @'
set -eu
target=/etc/ofertaativa/rclone.conf
tmp=$(mktemp /etc/ofertaativa/rclone.conf.new.XXXXXX)
backup=""
cleanup() {
    rm -f "$tmp"
    if [ -n "$backup" ]; then rm -f "$backup"; fi
}
trap cleanup EXIT
base64 -d > "$tmp"
chmod 600 "$tmp"
chown root:root "$tmp"
if [ -f "$target" ]; then
    backup=$(mktemp /etc/ofertaativa/rclone.conf.rollback.XXXXXX)
    cp -p "$target" "$backup"
fi
install -o root -g root -m 600 "$tmp" "$target"
if ! rclone lsf ofertaativa-r2:ofertaativa/ofertaativa-backups --config "$target" --max-depth 1 >/dev/null; then
    if [ -n "$backup" ]; then
        install -o root -g root -m 600 "$backup" "$target"
    else
        rm -f "$target"
    fi
    echo "status=failed configuration=rolled_back" >&2
    exit 1
fi
test "$(stat -c '%a %U:%G' "$target")" = "600 root:root"
echo "status=success credential=validated timer=unchanged"
'@

    $encoded | & ssh -T "root@$VpsHost" $remoteScript
    if ($LASTEXITCODE -ne 0) {
        throw "Provisionamento falhou; configuracao anterior foi restaurada"
    }
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer)
    $secretPlain = $null
    $secretSecure = $null
    $configuration = $null
    $encoded = $null
}
