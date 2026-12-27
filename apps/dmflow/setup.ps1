# Guided installer for an existing source checkout.
[CmdletBinding()]
param([switch]$CheckOnly, [switch]$InstallPrerequisites, [switch]$ConfigureOnly,
      [switch]$Reconfigure, [switch]$ImportEnv, [ValidateSet('local','vps')][string]$Mode)
$ErrorActionPreference = 'Stop'
if ($InstallPrerequisites) {
    & (Join-Path $PSScriptRoot 'scripts/doctor.ps1') -Install
    exit $LASTEXITCODE
}
$parameters = @{}
if ($CheckOnly) { $parameters.CheckOnly = $true }
if ($ConfigureOnly) { $parameters.ConfigureOnly = $true }
if ($Reconfigure) { $parameters.Reconfigure = $true }
if ($ImportEnv) { $parameters.ImportEnv = $true }
if ($Mode) { $parameters.Mode = $Mode }
& (Join-Path $PSScriptRoot 'installer/install.ps1') @parameters
exit $LASTEXITCODE
