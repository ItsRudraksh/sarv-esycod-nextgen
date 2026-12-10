#Requires -Version 7.0
<#
.SYNOPSIS
    Starts the complete ESYCOD NextGen native Windows dev stack:
    PostgreSQL 18 Service + Spring Boot 4.2 (Java 25) + Vite 8.4 (React 19).
.DESCRIPTION
    Zero Docker, Zero WSL. Loads backend/.env.local, verifies PostgreSQL is running,
    and launches backend and frontend either in split Windows Terminal panes or
    PowerShell 7 background jobs with unified Ctrl+C shutdown.
#>

[CmdletBinding()]
param(
    [string]$BackendDir  = '.\backend',
    [string]$FrontendDir = '.\frontend',
    [int]   $BackendPort = 8080,
    [int]   $FrontendPort = 5173,
    [switch]$UseWindowsTerminal
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Import-DotEnv {
    param([string]$Path)
    if (-not (Test-Path $Path)) {
        Write-Warning "Env file not found at $Path. Run 02-init-postgres-db.ps1 first."
        return
    }
    Get-Content $Path | ForEach-Object {
        $line = $_.Trim()
        if ($line -and -not $line.StartsWith('#') -and $line.Contains('=')) {
            $parts = $line.Split('=', 2)
            [Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim(), 'Process')
        }
    }
}

Write-Host "==> Checking PostgreSQL Windows Service..." -ForegroundColor Cyan
$pgSvc = Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $pgSvc) {
    throw "PostgreSQL Windows Service not found."
}
if ($pgSvc.Status -ne 'Running') {
    Write-Host "Starting $($pgSvc.Name)..." -ForegroundColor Yellow
    Start-Service -Name $pgSvc.Name
}
Write-Host "  [OK] $($pgSvc.Name) is Running." -ForegroundColor Green

$absBackend  = (Resolve-Path $BackendDir).Path
$absFrontend = (Resolve-Path $FrontendDir).Path
Import-DotEnv -Path (Join-Path $absBackend '.env.local')

if ($UseWindowsTerminal -and (Get-Command wt -ErrorAction SilentlyContinue)) {
    Write-Host "==> Launching split panes in Windows Terminal..." -ForegroundColor Cyan
    $backendCmd  = "Set-Location '$absBackend'; .\mvnw.cmd spring-boot:run"
    $frontendCmd = "Set-Location '$absFrontend'; pnpm dev --port $FrontendPort"
    wt -w 0 new-tab --title "ESYCOD API (Spring Boot 4.2)" pwsh -NoExit -Command $backendCmd `; split-pane -V --title "ESYCOD Web (Vite 8.4)" pwsh -NoExit -Command $frontendCmd
    return
}

Write-Host "==> Starting Spring Boot 4.2 API (http://localhost:$BackendPort) and Vite 8.4 UI (http://localhost:$FrontendPort)..." -ForegroundColor Cyan
$apiJob = Start-ThreadJob -Name 'esycod-api' -ScriptBlock {
    param($dir)
    Set-Location $dir
    & .\mvnw.cmd spring-boot:run
} -ArgumentList $absBackend

$webJob = Start-ThreadJob -Name 'esycod-web' -ScriptBlock {
    param($dir, $port)
    Set-Location $dir
    & pnpm dev --port $port
} -ArgumentList $absFrontend, $FrontendPort

Write-Host "Press Ctrl+C to stop both services cleanly.`n" -ForegroundColor Yellow

try {
    while ($apiJob.State -eq 'Running' -or $webJob.State -eq 'Running') {
        Receive-Job -Job $apiJob | ForEach-Object { Write-Host "[API] $_" -ForegroundColor DarkCyan }
        Receive-Job -Job $webJob | ForEach-Object { Write-Host "[WEB] $_" -ForegroundColor Magenta }
        Start-Sleep -Milliseconds 300
    }
}
finally {
    Write-Host "`n==> Shutting down dev stack..." -ForegroundColor Yellow
    Stop-Job -Job $apiJob, $webJob -ErrorAction SilentlyContinue
    Remove-Job -Job $apiJob, $webJob -Force -ErrorAction SilentlyContinue
    Write-Host "Stopped cleanly." -ForegroundColor Green
}
