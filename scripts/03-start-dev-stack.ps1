#Requires -Version 7.0
<#
.SYNOPSIS
    Starts the complete ESYCOD NextGen native Windows dev stack:
    PostgreSQL 18 Service + Spring Boot 4.2 (Java 25) + Vite 8.4 (React 19).
.DESCRIPTION
    Zero Docker, Zero WSL. Supports phase locking for staged company demos
    (-MaxPhase 1..5), opt-in Debug Mode (-DebugMode) for the Live Test Runner,
    opt-in Tab Recorder (-EnableRecorder), and Swagger UI API documentation.
.EXAMPLE
    # Clean company demo showing up to Phase 2 (no debug tools, no recorder, no phase ticks)
    .\scripts\03-start-dev-stack.ps1 -MaxPhase 2
.EXAMPLE
    # Open in split Windows Terminal panes locked to Phase 2
    .\scripts\03-start-dev-stack.ps1 -UseWindowsTerminal -MaxPhase 2
.EXAMPLE
    # Full platform with Debug Mode + Live Test Runner enabled
    .\scripts\03-start-dev-stack.ps1 -MaxPhase 5 -DebugMode
.EXAMPLE
    # Full platform with Debug Mode + Live Tab Recorder enabled
    .\scripts\03-start-dev-stack.ps1 -DebugMode -EnableRecorder
#>

[CmdletBinding()]
param(
    [string]$BackendDir  = '.\backend',
    [string]$FrontendDir = '.\frontend',
    [int]   $BackendPort = 8080,
    [int]   $FrontendPort = 5173,
    [ValidateRange(1, 5)]
    [int]   $MaxPhase = 5,
    [switch]$DebugMode,
    [switch]$EnableRecorder,
    [switch]$DisableSwagger,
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

function ConvertTo-EncodedPwshCommand {
    param([string]$ScriptText)
    return [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($ScriptText))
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
$envLocalPath = Join-Path $absBackend '.env.local'
Import-DotEnv -Path $envLocalPath

$debugVal    = if ($DebugMode) { 'true' } else { 'false' }
$recorderVal = if ($DebugMode -and $EnableRecorder) { 'true' } else { 'false' }
$swaggerVal  = if ($DisableSwagger) { 'false' } else { 'true' }

if ($EnableRecorder -and -not $DebugMode) {
    Write-Warning "-EnableRecorder requires -DebugMode; recorder will remain OFF."
}

$env:VITE_MAX_PHASE               = "$MaxPhase"
$env:VITE_DEBUG_MODE              = $debugVal
$env:VITE_ENABLE_RECORDER         = $recorderVal
$env:SPRINGDOC_SWAGGER_UI_ENABLED = $swaggerVal
$env:SPRINGDOC_API_DOCS_ENABLED   = $swaggerVal

Write-Host ""
Write-Host "  ESYCOD NextGen Launch Configuration" -ForegroundColor Cyan
Write-Host "  -----------------------------------" -ForegroundColor DarkGray
Write-Host "  Phase Lock    : Phase 1 -> $MaxPhase" -ForegroundColor White
Write-Host "  Debug Mode    : $debugVal (Live Tester & Seed Dev Data)" -ForegroundColor White
Write-Host "  Live Recorder : $recorderVal" -ForegroundColor White
Write-Host "  Web UI        : http://localhost:$FrontendPort" -ForegroundColor Green
Write-Host "  API Server    : http://localhost:$BackendPort" -ForegroundColor Green
if (-not $DisableSwagger) {
    Write-Host "  Swagger Docs  : http://localhost:$BackendPort/swagger-ui.html" -ForegroundColor Green
}
Write-Host ""

if ($UseWindowsTerminal -and (Get-Command wt -ErrorAction SilentlyContinue)) {
    Write-Host "==> Launching split panes in Windows Terminal..." -ForegroundColor Cyan

    # Use -EncodedCommand so wt.exe never splits on semicolons inside PowerShell commands,
    # and reload .env.local inside the backend pane because wt.exe spawns from the WT server process.
    $backendScript = @"
Set-Location '$absBackend'
if (Test-Path '$envLocalPath') {
    Get-Content '$envLocalPath' | ForEach-Object {
        `$l = `$_.Trim()
        if (`$l -and -not `$l.StartsWith('#') -and `$l.Contains('=')) {
            `$p = `$l.Split('=', 2)
            [Environment]::SetEnvironmentVariable(`$p[0].Trim(), `$p[1].Trim(), 'Process')
        }
    }
}
`$env:SPRINGDOC_SWAGGER_UI_ENABLED = '$swaggerVal'
`$env:SPRINGDOC_API_DOCS_ENABLED   = '$swaggerVal'
.\mvnw.cmd spring-boot:run
"@

    $frontendScript = @"
Set-Location '$absFrontend'
`$env:VITE_MAX_PHASE       = '$MaxPhase'
`$env:VITE_DEBUG_MODE      = '$debugVal'
`$env:VITE_ENABLE_RECORDER = '$recorderVal'
pnpm dev --port $FrontendPort
"@

    $backendEncoded  = ConvertTo-EncodedPwshCommand $backendScript
    $frontendEncoded = ConvertTo-EncodedPwshCommand $frontendScript

    & wt -w 0 new-tab --title "ESYCOD API (Spring Boot 4.2)" -d $absBackend pwsh -NoExit -EncodedCommand $backendEncoded `; split-pane -V --title "ESYCOD Web (Phase $MaxPhase)" -d $absFrontend pwsh -NoExit -EncodedCommand $frontendEncoded
    return
}

Write-Host "==> Starting Spring Boot 4.2 API and Vite 8.4 UI..." -ForegroundColor Cyan
$apiJob = Start-ThreadJob -Name 'esycod-api' -ScriptBlock {
    param($dir, $swagger)
    $env:SPRINGDOC_SWAGGER_UI_ENABLED = $swagger
    $env:SPRINGDOC_API_DOCS_ENABLED   = $swagger
    Set-Location $dir
    & .\mvnw.cmd spring-boot:run 2>&1
} -ArgumentList $absBackend, $swaggerVal

$webJob = Start-ThreadJob -Name 'esycod-web' -ScriptBlock {
    param($dir, $port, $phase, $dbg, $rec)
    $env:VITE_MAX_PHASE       = "$phase"
    $env:VITE_DEBUG_MODE      = $dbg
    $env:VITE_ENABLE_RECORDER = $rec
    Set-Location $dir
    & pnpm dev --port $port 2>&1
} -ArgumentList $absFrontend, $FrontendPort, $MaxPhase, $debugVal, $recorderVal

Write-Host "Press Ctrl+C to stop both services cleanly.`n" -ForegroundColor Yellow

try {
    while ($apiJob.State -eq 'Running' -or $webJob.State -eq 'Running') {
        Receive-Job -Job $apiJob | ForEach-Object { Write-Host "[API] $_" -ForegroundColor DarkCyan }
        Receive-Job -Job $webJob | ForEach-Object { Write-Host "[WEB] $_" -ForegroundColor Magenta }
        Start-Sleep -Milliseconds 250
    }
    Receive-Job -Job $apiJob | ForEach-Object { Write-Host "[API] $_" -ForegroundColor DarkCyan }
    Receive-Job -Job $webJob | ForEach-Object { Write-Host "[WEB] $_" -ForegroundColor Magenta }
}
finally {
    Write-Host "`n==> Shutting down dev stack..." -ForegroundColor Yellow
    Stop-Job -Job $apiJob, $webJob -ErrorAction SilentlyContinue
    Remove-Job -Job $apiJob, $webJob -Force -ErrorAction SilentlyContinue
    Write-Host "Stopped cleanly." -ForegroundColor Green
}
