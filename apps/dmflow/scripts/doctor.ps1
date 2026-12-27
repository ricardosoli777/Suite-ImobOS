# Inventário do host. -Install requer confirmação antes de instalar software.
[CmdletBinding()]
param([switch]$Install)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
function Has-Tool([string]$Name) { return [bool](Get-Command $Name -ErrorAction SilentlyContinue) }
function Confirm-Install([string]$Action) {
    Write-Host "`n$Action"
    return ((Read-Host 'Digite INSTALAR para autorizar; Enter cancela') -ceq 'INSTALAR')
}
Write-Host "DMFlow - inventário ($([System.Environment]::OSVersion.VersionString))"
Write-Host 'Obrigatórios no host: Docker e Compose. Demais ferramentas são informativas.'
foreach ($tool in @('docker', 'git', 'node', 'npm', 'ffmpeg', 'ffprobe', 'openssl', 'python', 'winget', 'wsl')) {
    if (Has-Tool $tool) {
      try {
        $version = if ($tool -in @('ffmpeg','ffprobe')) { & $tool -version 2>$null | Select-Object -First 1 }
        elseif ($tool -eq 'openssl') { & $tool version 2>$null | Select-Object -First 1 }
        elseif ($tool -eq 'wsl') { 'Disponível; verifique WSL 2 no Docker Desktop' }
        else { & $tool --version 2>$null | Select-Object -First 1 }
        Write-Host "[INSTALADO] $tool : $version"
      } catch { Write-Host "[INACESSIVEL] $tool existe, mas não pôde ser executado nesta sessão." }
    } else { Write-Host "[AUSENTE] $tool (opcional, exceto docker)" }
}
if ($Install -and -not (Has-Tool 'docker')) {
    if (-not (Has-Tool 'winget')) {
        Write-Host 'WinGet ausente. Instale Docker Desktop: https://docs.docker.com/desktop/setup/install/windows-install/'
        exit 1
    }
    if (-not (Confirm-Install 'Instalar Docker Desktop: winget install --id Docker.DockerDesktop --exact --source winget. O instalador poderá solicitar elevação, WSL 2 e reinicialização. Os termos serão apresentados pelo WinGet.')) {
        Write-Host 'Instalação cancelada.'; exit 1
    }
    & winget install --id Docker.DockerDesktop --exact --source winget
    if ($LASTEXITCODE -ne 0) { throw 'A instalação do Docker não terminou com sucesso. Confira a saída do WinGet.' }
    Write-Host 'Abra Docker Desktop, habilite contêineres Linux e execute novamente em um novo terminal.'
}
$missing = 0
if (-not (Has-Tool 'docker')) { Write-Host '[FALTA] Docker'; $missing = 1 }
else {
  try {
    & docker compose version 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host '[FALTA] Compose v2+. Atualize a instalação Docker existente pelo mesmo método; não será substituída.'; $missing = 1
    }
    & docker info *> $null
    if ($LASTEXITCODE -ne 0) { Write-Host '[FALTA] Docker iniciado e acesso ao daemon. Abra Docker Desktop.'; $missing = 1 }
    else {
        $containerOS = & docker info --format '{{.OSType}}'
        if ($containerOS -ne 'linux') { Write-Host '[FALTA] Selecione contêineres Linux no Docker Desktop.'; $missing = 1 }
        else { Write-Host '[OK] Docker Linux acessível.' }
        Write-Host 'Serviços deste projeto (se configurados):'
        & docker compose ps --format 'table {{.Name}}\t{{.State}}\t{{.Health}}' 2>$null
        Write-Host 'Contêineres DMFlow existentes:'
        & docker ps --filter name=dmflow --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'
    }
  } catch { Write-Host '[FALTA] Não foi possível consultar Docker/Compose nesta sessão.'; $missing = 1 }
}
$drive = Get-PSDrive -Name ([System.IO.Path]::GetPathRoot($root).TrimEnd('\').TrimEnd(':')) -ErrorAction SilentlyContinue
if ($drive -and $null -ne $drive.Free) { Write-Host ('Disco disponível: {0:N1} GB' -f ($drive.Free / 1GB)) }
else { Write-Host 'Disco disponível: consulta indisponível nesta sessão.' }
Write-Host 'Portas do Compose: 3000, 4000, 9001. Uso atual pode ser do próprio DMFlow.'
if (Has-Tool 'Get-NetTCPConnection') {
    Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object LocalPort -in @(3000,4000,9001) | Select-Object LocalAddress,LocalPort | Format-Table
}
if (Test-Path -LiteralPath '.env') { Write-Host '[CONFIG] .env existente; preservado. Valores não exibidos.' }
else { Write-Host '[CONFIG] .env ausente. O setup cria o exemplo para preenchimento.' }
Write-Host 'PostgreSQL 16, Redis 7, MinIO, Node e FFmpeg são fornecidos pelas imagens. Serviços externos exigem configuração no painel/.env.'
exit $missing
