[CmdletBinding()]
param([switch]$CheckOnly, [switch]$ConfigureOnly, [switch]$Reconfigure, [switch]$ImportEnv,
      [ValidateSet('local','vps')][string]$Mode, [string]$Directory)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
function Find-Python {
    foreach ($candidate in @('python', 'python3', 'py')) {
        $command = Get-Command $candidate -ErrorAction SilentlyContinue
        if ($command -and $command.Source -notlike '*WindowsApps*') {
            & $command.Source -c 'import sys; sys.exit(sys.version_info < (3,9))' 2>$null
            if ($LASTEXITCODE -eq 0) { return $command.Source }
        }
    }
    foreach ($candidate in @("$env:LOCALAPPDATA\Programs\Python\Python313\python.exe", "$env:ProgramFiles\Python313\python.exe")) {
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    return $null
}
$python = Find-Python
if (-not $python) {
    if ($CheckOnly) { Write-Host 'Python 3.9+ ausente. Execute sem -CheckOnly para instalar.'; exit 1 }
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        throw 'Instale o App Installer (WinGet) pela Microsoft Store ou Python 3.9+ em https://www.python.org/downloads/windows/ e execute novamente.'
    }
    if ((Read-Host 'Instalar Python 3.13 pelo WinGet? [s/N]') -notmatch '^[sS]$') { exit 1 }
    & winget install --id Python.Python.3.13 --exact --source winget
    if ($LASTEXITCODE -ne 0) { throw 'O WinGet não concluiu a instalação do Python.' }
    $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
    $python = Find-Python
    if (-not $python) { throw 'Abra um novo PowerShell e execute o mesmo instalador para continuar.' }
}
$arguments = @()
if ($CheckOnly) { $arguments += '--check' }
if ($ConfigureOnly) { $arguments += '--configure-only' }
if ($Reconfigure) { $arguments += '--reconfigure' }
if ($ImportEnv) { $arguments += '--import-env' }
if ($Mode) { $arguments += @('--mode', $Mode) }
if (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'install.py')) {
    & $python (Join-Path $PSScriptRoot 'install.py') @arguments
    exit $LASTEXITCODE
}
if ($Directory) { $arguments += @('--directory', $Directory) }
$tempBootstrap = Join-Path ([IO.Path]::GetTempPath()) ('dmflow-' + [guid]::NewGuid() + '.py')
try {
    Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/ricardosoli777/DmFlow/main/installer/bootstrap.py' -OutFile $tempBootstrap
    & $python $tempBootstrap @arguments
    $result = $LASTEXITCODE
} finally { Remove-Item -LiteralPath $tempBootstrap -ErrorAction SilentlyContinue }
exit $result
