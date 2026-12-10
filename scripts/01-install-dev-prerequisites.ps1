#Requires -Version 7.0
<#
.SYNOPSIS
    Installs all native Windows 10/11 development prerequisites for ESYCOD NextGen
    (Zero Docker, Zero WSL).
.DESCRIPTION
    Uses winget to install PowerShell 7, Git, Eclipse Temurin JDK 25 LTS,
    PostgreSQL 18 (native Windows Service), Node.js LTS, pnpm, and Windows Terminal.
    Optionally installs Caddy for local HTTPS testing.
#>

[CmdletBinding()]
param(
    [switch]$IncludeLocalCaddy
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Write-Step {
    param([string]$Message)
    Write-Host "`n==> $Message" -ForegroundColor Cyan
}

function Assert-WingetAvailable {
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        throw "winget is not available. Install 'App Installer' from the Microsoft Store first."
    }
}

function Install-WingetPackage {
    param(
        [Parameter(Mandatory)][string]$Id,
        [Parameter(Mandatory)][string]$Label
    )
    Write-Host "Checking $Label ($Id)..." -ForegroundColor Gray
    $installed = winget list --id $Id --exact --accept-source-agreements 2>$null | Out-String
    if ($installed -match [regex]::Escape($Id)) {
        Write-Host "  [OK] $Label already installed." -ForegroundColor Green
        return
    }
    Write-Host "  Installing $Label..." -ForegroundColor Yellow
    winget install --id $Id --exact --source winget --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "winget exited with code $LASTEXITCODE for $Label. Verify manually if a reboot or prompt is required."
    }
}

Write-Step "Verifying winget availability"
Assert-WingetAvailable

$packages = @(
    @{ Id = 'Microsoft.PowerShell';        Label = 'PowerShell 7+' }
    @{ Id = 'Git.Git';                     Label = 'Git for Windows' }
    @{ Id = 'EclipseAdoptium.Temurin.25.JDK'; Label = 'Eclipse Temurin JDK 25 LTS' }
    @{ Id = 'PostgreSQL.PostgreSQL.18';    Label = 'PostgreSQL 18 (Native Windows Service)' }
    @{ Id = 'OpenJS.NodeJS.LTS';           Label = 'Node.js LTS' }
    @{ Id = 'pnpm.pnpm';                   Label = 'pnpm Package Manager' }
    @{ Id = 'Microsoft.WindowsTerminal';   Label = 'Windows Terminal' }
)

if ($IncludeLocalCaddy) {
    $packages += @{ Id = 'CaddyServer.Caddy'; Label = 'Caddy Web Server (Optional Local HTTPS)' }
}

Write-Step "Installing native Windows toolchain (No Docker / No WSL)"
foreach ($pkg in $packages) {
    Install-WingetPackage -Id $pkg.Id -Label $pkg.Label
}

Write-Step "Refreshing PATH in current session"
$machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
$userPath    = [Environment]::GetEnvironmentVariable('Path', 'User')
$env:Path    = "$machinePath;$userPath"

Write-Step "Verifying installed versions"
$checks = @(
    @{ Name = 'PowerShell'; Cmd = { $PSVersionTable.PSVersion.ToString() } }
    @{ Name = 'Git';        Cmd = { (git --version) } }
    @{ Name = 'Java';       Cmd = { (java -version 2>&1 | Select-Object -First 1) } }
    @{ Name = 'Node.js';    Cmd = { (node -v) } }
    @{ Name = 'pnpm';       Cmd = { (pnpm -v) } }
)

foreach ($check in $checks) {
    try {
        $ver = & $check.Cmd
        Write-Host ("  {0,-12}: {1}" -f $check.Name, $ver) -ForegroundColor Green
    } catch {
        Write-Warning ("  {0,-12}: Not found in current PATH. Open a new PowerShell 7 window." -f $check.Name)
    }
}

Write-Host "`nPostgreSQL 18 bin folder (add to System PATH if psql is not found):" -ForegroundColor Cyan
Write-Host "  C:\Program Files\PostgreSQL\18\bin" -ForegroundColor White
Write-Host "`nNext step: Open a fresh PowerShell 7 terminal and run .\02-init-postgres-db.ps1" -ForegroundColor Green
