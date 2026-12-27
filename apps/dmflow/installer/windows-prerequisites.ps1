# Called by the guided installer only after approval to install dependencies.
$ErrorActionPreference = 'Stop'
$wsl = Get-Command wsl.exe -ErrorAction SilentlyContinue
if ($wsl) {
    & $wsl.Source --status *> $null
    if ($LASTEXITCODE -eq 0) { exit 0 }
}
Write-Host 'Docker Desktop precisa de WSL 2 e virtualização habilitada no Windows.'
if ((Read-Host 'Preparar WSL 2 agora? Pode pedir UAC e reinicialização [s/N]') -notmatch '^[sS]$') {
    throw 'Prepare WSL 2 conforme https://learn.microsoft.com/windows/wsl/install e execute novamente.'
}
$process = Start-Process -FilePath 'wsl.exe' -ArgumentList @('--install','--no-distribution') -Verb RunAs -WindowStyle Hidden -Wait -PassThru
if ($process.ExitCode -ne 0 -and $process.ExitCode -ne 3010) { throw 'WSL não foi instalado. Confira virtualização/versão do Windows e tente novamente.' }
Write-Host 'WSL preparado. Se o Windows solicitar, reinicie e execute o mesmo instalador para retomar.'
