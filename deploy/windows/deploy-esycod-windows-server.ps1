#Requires -Version 7.0
#Requires -RunAsAdministrator
<#
.SYNOPSIS
    Clean, repeatable native Windows Server deployment for ESYCOD NextGen on SARV-PC.
.DESCRIPTION
    Safely stops ONLY ESYCOD (never touches Jenkins, NCS, Pharma ERP/IMP, Gaushala,
    Exhibition Portal, or other Caddy sites), optionally wipes and recreates esycod_prod
    with fresh credentials and a brand-new Ed25519 QR signing keypair, pulls latest main,
    builds Spring Boot 4.2 + Vite 8.4, writes locked-down prod config, updates C:\esycod\esycod.caddy,
    reloads Caddy without downtime, registers a clean jdk-25 Scheduled Task + daily pg_dump backup,
    and runs live health checks.
.EXAMPLE
    # Full wipe & fresh production deploy on IP:8088
    .\deploy-esycod-windows-server.ps1 -WipeDatabase
.EXAMPLE
    # Routine zero-wipe code update (keeps DB & Ed25519 keys intact)
    .\deploy-esycod-windows-server.ps1
#>

[CmdletBinding()]
param(
    [string]$InstallRoot   = "C:\esycod",
    [string]$RepoUrl       = "https://github.com/ItsRudraksh/sarv-esycod-nextgen.git",
    [string]$Branch        = "main",
    [string]$JavaExe       = "C:\Program Files\Java\jdk-25.0.5.1\bin\java.exe",
    [string]$CaddyExe      = "C:\caddy\caddy.exe",
    [string]$Caddyfile     = "C:\caddy\Caddyfile",
    [int]   $BackendPort   = 18088,
    [int]   $PublicPort    = 8088,
    [string]$DbName        = "esycod_prod",
    [string]$DbUser        = "esycod_app",
    [string]$PgSuperUser   = "postgres",
    [string]$AdminEmail    = "itsupport@sarvbiolabs.com",
    [ValidateRange(1, 5)]
    [int]   $MaxPhase      = 5,
    [switch]$WipeDatabase,
    [switch]$EnableSwagger,
    [switch]$HttpsEnabled
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

function New-RandomSecret([int]$Length = 32) {
    $chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%^&*"
    $bytes = [byte[]]::new($Length)
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
    -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

function Find-PsqlExe {
    $candidates = @(
        "C:\Program Files\PostgreSQL\19\bin\psql.exe",
        "C:\Program Files\PostgreSQL\18\bin\psql.exe",
        "C:\Program Files\PostgreSQL\17\bin\psql.exe"
    )
    foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
    $cmd = Get-Command psql.exe -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw "psql.exe not found. Ensure PostgreSQL 18/19 bin is installed."
}

function Find-PgDumpExe {
    $psql = Find-PsqlExe
    $pgDump = Join-Path (Split-Path $psql -Parent) "pg_dump.exe"
    if (Test-Path $pgDump) { return $pgDump }
    throw "pg_dump.exe not found next to psql.exe."
}

function Ensure-Pnpm {
    if (Get-Command pnpm -ErrorAction SilentlyContinue) { return }
    Write-Host "==> pnpm not on PATH; enabling via corepack / npm..." -ForegroundColor Yellow
    if (Get-Command corepack -ErrorAction SilentlyContinue) {
        corepack enable | Out-Null
        corepack prepare pnpm@latest --activate | Out-Null
    }
    if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
        npm install -g pnpm | Out-Null
    }
    if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
        throw "Failed to install or locate pnpm on PATH."
    }
}

function New-Ed25519Keypair([string]$JavaBin) {
    $tmpJava = Join-Path $env:TEMP "GenEd25519.java"
    @'
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.util.Base64;
public class GenEd25519 {
    public static void main(String[] args) throws Exception {
        KeyPair kp = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        System.out.println("PRIV=" + Base64.getEncoder().encodeToString(kp.getPrivate().getEncoded()));
        System.out.println("PUB=" + Base64.getEncoder().encodeToString(kp.getPublic().getEncoded()));
    }
}
'@ | Set-Content -Path $tmpJava -Encoding UTF8
    try {
        $out = & $JavaBin $tmpJava
        $priv = ($out | Where-Object { $_ -like "PRIV=*" } | Select-Object -First 1).Substring(5).Trim()
        $pub  = ($out | Where-Object { $_ -like "PUB=*" }  | Select-Object -First 1).Substring(4).Trim()
        if (-not $priv -or -not $pub) { throw "Ed25519 key generation returned empty output." }
        return @{ Private = $priv; Public = $pub }
    } finally {
        Remove-Item $tmpJava -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  ESYCOD NextGen — Native Windows Server Production Deploy" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

if (-not (Test-Path $JavaExe)) { throw "Java 25 executable not found at $JavaExe" }
if (-not (Test-Path $CaddyExe)) { throw "Caddy executable not found at $CaddyExe" }
$psqlExe   = Find-PsqlExe
$pgDumpExe = Find-PgDumpExe
Ensure-Pnpm

$srcDir    = Join-Path $InstallRoot "src"
$webDir    = Join-Path $InstallRoot "web"
$cfgDir    = Join-Path $InstallRoot "config"
$logDir    = Join-Path $InstallRoot "logs"
$dataDir   = Join-Path $InstallRoot "data\qr-proofs"
$backupDir = Join-Path $InstallRoot "backups"
$propsFile = Join-Path $cfgDir "application.properties"
$jarPath   = Join-Path $InstallRoot "app.jar"
$caddyPart = Join-Path $InstallRoot "esycod.caddy"

New-Item -ItemType Directory -Path $InstallRoot, $cfgDir, $logDir, $dataDir, $backupDir -Force | Out-Null

# 1. Stop ONLY ESYCOD API (never touch other Java apps or Caddy)
Write-Host "`n[1/7] Stopping existing ESYCOD API process & task..." -ForegroundColor Yellow
$task = Get-ScheduledTask -TaskName "esycod-api" -ErrorAction SilentlyContinue
if ($task) {
    Stop-ScheduledTask -TaskName "esycod-api" -ErrorAction SilentlyContinue
}
Get-CimInstance Win32_Process -Filter "Name = 'java.exe'" | Where-Object {
    $_.CommandLine -and $_.CommandLine -match [regex]::Escape($jarPath)
} | ForEach-Object {
    Write-Host "  Killing ESYCOD PID $($_.ProcessId)..." -ForegroundColor DarkYellow
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Seconds 2

# 2. Wipe & recreate PostgreSQL DB + fresh secrets if -WipeDatabase (or first install)
$needFreshConfig = $WipeDatabase -or (-not (Test-Path $propsFile))
$dbPassword    = $null
$adminPassword = $null
$keyId         = "sarv-prod-ed25519-$(Get-Date -Format 'yyyyMMdd')"

if ($WipeDatabase) {
    Write-Host "`n[2/7] Wiping & recreating PostgreSQL database '$DbName' + clearing QR proof files..." -ForegroundColor Yellow
    if (-not $env:PGPASSWORD) {
        $secPg = Read-Host "Enter PostgreSQL superuser ('$PgSuperUser') password" -AsSecureString
        $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
            [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPg)
        )
    }
    $dbPassword = New-RandomSecret -Length 32
    $sql = @"
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DbName' AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS $DbName;
DO `$`$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$DbUser') THEN
        CREATE ROLE $DbUser LOGIN PASSWORD '$dbPassword';
    ELSE
        ALTER ROLE $DbUser WITH LOGIN PASSWORD '$dbPassword';
    END IF;
END
`$`$;
CREATE DATABASE $DbName OWNER $DbUser ENCODING 'UTF8';
GRANT ALL PRIVILEGES ON DATABASE $DbName TO $DbUser;
"@
    $tmpSql = Join-Path $env:TEMP "esycod_wipe.sql"
    $sql | Set-Content -Path $tmpSql -Encoding UTF8
    try {
        & $psqlExe -h 127.0.0.1 -U $PgSuperUser -d postgres -v ON_ERROR_STOP=1 -f $tmpSql
        if ($LASTEXITCODE -ne 0) { throw "PostgreSQL wipe/recreate failed." }
    } finally {
        Remove-Item $tmpSql -Force -ErrorAction SilentlyContinue
    }

    Remove-Item (Join-Path $dataDir "*") -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item (Join-Path $logDir "*")  -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "  [OK] Fresh empty database '$DbName' created and QR proofs/logs cleared." -ForegroundColor Green
} else {
    Write-Host "`n[2/7] Keeping existing database '$DbName' and config intact." -ForegroundColor Cyan
}

if ($needFreshConfig) {
    if (-not $dbPassword) { throw "Cannot generate fresh application.properties without -WipeDatabase." }
    $keys          = New-Ed25519Keypair -JavaBin $JavaExe
    $adminPassword = "SarvProd!" + (New-RandomSecret -Length 14)
    $cookieSec     = if ($HttpsEnabled) { "true" } else { "false" }
    $swaggerFlag   = if ($EnableSwagger) { "true" } else { "false" }

    @"
# ESYCOD NextGen Production Configuration (Generated $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
spring.datasource.url=jdbc:postgresql://127.0.0.1:5432/$DbName
spring.datasource.username=$DbUser
spring.datasource.password=$dbPassword

# Persistent Ed25519 QR Signing Keypair (NEVER lose or rotate without archival)
esycod.qr.key-id=$keyId
esycod.qr.private-key-base64=$($keys.Private)
esycod.qr.public-key-base64=$($keys.Public)
esycod.storage.proof-dir=$($dataDir -replace '\\','/')

# Internal bind behind Caddy reverse proxy
server.address=127.0.0.1
server.port=$BackendPort
server.forward-headers-strategy=framework

# Plain HTTP vs HTTPS transport flags (flip all 3 to true once HTTPS domain is enabled)
server.servlet.session.cookie.secure=$cookieSec
esycod.security.csrf-cookie-secure=$cookieSec
esycod.security.hsts-enabled=$cookieSec

# Swagger API Docs (OFF in production by default)
springdoc.swagger-ui.enabled=$swaggerFlag
springdoc.api-docs.enabled=$swaggerFlag

# One-time initial ADMIN bootstrap (only runs when users table is empty; remove after first login)
esycod.bootstrap.admin-email=$AdminEmail
esycod.bootstrap.admin-name=IT Support Admin
esycod.bootstrap.admin-password=$adminPassword
"@ | Set-Content -Path $propsFile -Encoding UTF8

    # Lock config folder ACL to Administrators + SYSTEM only
    & icacls $cfgDir /inheritance:r /grant:r "SYSTEM:(OI)(CI)F" "Administrators:(OI)(CI)F" | Out-Null

    $credNote = Join-Path $cfgDir "INITIAL_CREDENTIALS.txt"
    @"
ESYCOD NextGen Fresh Production Credentials ($(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
=====================================================================
Web URL       : http://43.225.195.200:$PublicPort/login
Admin Email   : $AdminEmail
Admin Password: $adminPassword
QR Key ID     : $keyId
DB Name / User: $DbName / $DbUser

SECURITY NOTE: After logging in and changing your password (or creating staff accounts),
delete this file and remove esycod.bootstrap.admin-password from application.properties.
"@ | Set-Content -Path $credNote -Encoding UTF8
    Write-Host "  [OK] Hardened application.properties & fresh Ed25519 keypair written (ACL locked)." -ForegroundColor Green
}

# 3. Pull latest source from GitHub
Write-Host "`n[3/7] Syncing latest '$Branch' from GitHub into $srcDir..." -ForegroundColor Yellow
if (Test-Path (Join-Path $srcDir ".git")) {
    git -C $srcDir fetch origin
    git -C $srcDir checkout $Branch
    git -C $srcDir reset --hard "origin/$Branch"
} else {
    if (Test-Path $srcDir) { Remove-Item $srcDir -Recurse -Force }
    git clone --branch $Branch $RepoUrl $srcDir
}
$commitHash = (git -C $srcDir rev-parse --short HEAD).Trim()
Write-Host "  [OK] Source synced at commit $commitHash." -ForegroundColor Green

# 4. Build Backend JAR & Frontend static dist
Write-Host "`n[4/7] Building Spring Boot 4.2 fat JAR (Java 25)..." -ForegroundColor Yellow
Push-Location (Join-Path $srcDir "backend")
try {
    $env:JAVA_HOME = Split-Path (Split-Path $JavaExe -Parent) -Parent
    & .\mvnw.cmd clean package -DskipTests
    if ($LASTEXITCODE -ne 0) { throw "Maven package failed." }
    $builtJar = Get-ChildItem ".\target\*.jar" | Where-Object { $_.Name -notlike "*.original" } | Select-Object -First 1
    if (-not $builtJar) { throw "Built JAR not found in target/." }
    Copy-Item $builtJar.FullName $jarPath -Force
    Write-Host "  [OK] Deployed JAR -> $jarPath ($([math]::Round($builtJar.Length/1MB,2)) MB)" -ForegroundColor Green
} finally {
    Pop-Location
}

Write-Host "`n[5/7] Building Vite 8.4 production frontend (MaxPhase=$MaxPhase, DebugMode=false)..." -ForegroundColor Yellow
Push-Location (Join-Path $srcDir "frontend")
try {
    $env:VITE_MAX_PHASE       = "$MaxPhase"
    $env:VITE_DEBUG_MODE      = "false"
    $env:VITE_ENABLE_RECORDER = "false"
    & pnpm install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw "pnpm install failed." }
    & pnpm build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build failed." }
    if (Test-Path $webDir) { Remove-Item $webDir -Recurse -Force }
    Copy-Item ".\dist" $webDir -Recurse -Force
    Write-Host "  [OK] Deployed static frontend -> $webDir" -ForegroundColor Green
} finally {
    Pop-Location
}

# 5. Write clean Caddy snippet & reload Caddy cleanly (zero downtime for other apps!)
Write-Host "`n[6/7] Updating $caddyPart and reloading Caddy..." -ForegroundColor Yellow
@"
:$PublicPort {
    encode zstd gzip

    header {
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Referrer-Policy "strict-origin-when-cross-origin"
        Permissions-Policy "camera=(self), microphone=(), geolocation=()"
        -Server
    }

    handle /api/* {
        reverse_proxy 127.0.0.1:$BackendPort
    }

    handle /verify/* {
        reverse_proxy 127.0.0.1:$BackendPort
    }

    handle /actuator/health* {
        reverse_proxy 127.0.0.1:$BackendPort
    }

    handle {
        root * $($webDir -replace '\\','/')
        try_files {path} /index.html
        file_server
    }
}
"@ | Set-Content -Path $caddyPart -Encoding UTF8

# Ensure main Caddyfile imports C:\esycod\esycod.caddy if not already present
$mainCaddy = Get-Content $Caddyfile -Raw
if ($mainCaddy -notmatch "esycod\.caddy") {
    Add-Content -Path $Caddyfile -Value "`nimport C:/esycod/esycod.caddy`n"
}
& $CaddyExe validate --config $Caddyfile
if ($LASTEXITCODE -ne 0) { throw "Caddyfile validation failed! Aborting reload." }
& $CaddyExe reload --config $Caddyfile
if ($LASTEXITCODE -ne 0) { Write-Warning "Caddy reload returned non-zero; verify Caddy process manually." }
else { Write-Host "  [OK] Caddy validated & reloaded with zero downtime." -ForegroundColor Green }

# 6. Register clean direct jdk-25 Scheduled Task (no duplicate javapath wrapper) + Daily pg_dump backup
Write-Host "`n[7/7] Registering 'esycod-api' service task + daily PostgreSQL backup task..." -ForegroundColor Yellow
$apiArgs = "-Xms256m -Xmx1g -jar `"$jarPath`" --spring.profiles.active=prod --spring.config.additional-location=file:$($cfgDir -replace '\\','/')/ --logging.file.name=$($logDir -replace '\\','/')/api.log"
$action   = New-ScheduledTaskAction -Execute $JavaExe -Argument $apiArgs -WorkingDirectory $InstallRoot
$trigger  = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName "esycod-api" -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName "esycod-api"

# Daily 02:00 AM PostgreSQL backup script & task
$backupScript = Join-Path $InstallRoot "backup-esycod-db.ps1"
@"
`$ErrorActionPreference = 'Stop'
`$props = Get-Content '$propsFile' | Where-Object { `$_ -match '^spring\.datasource\.password=' }
`$env:PGPASSWORD = (`$props -split '=', 2)[1].Trim()
`$file = Join-Path '$backupDir' ("esycod_prod_" + (Get-Date -Format 'yyyyMMdd_HHmmss') + ".dump")
& '$pgDumpExe' -h 127.0.0.1 -U '$DbUser' -Fc -f `$file '$DbName'
Get-ChildItem '$backupDir' -Filter '*.dump' | Where-Object { `$_.LastWriteTime -lt (Get-Date).AddDays(-30) } | Remove-Item -Force
"@ | Set-Content -Path $backupScript -Encoding UTF8

$bkAction  = New-ScheduledTaskAction -Execute "pwsh.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$backupScript`""
$bkTrigger = New-ScheduledTaskTrigger -Daily -At 2:00AM
Register-ScheduledTask -TaskName "esycod-pg-backup" -Action $bkAction -Trigger $bkTrigger -Principal $principal -Force | Out-Null

# Live verification poll (up to 45s)
Write-Host "`nWaiting for ESYCOD API on 127.0.0.1:$BackendPort ..." -ForegroundColor Cyan
$healthy = $false
for ($i = 1; $i -le 30; $i++) {
    Start-Sleep -Seconds 2
    try {
        $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$BackendPort/api/v1/health" -UseBasicParsing -TimeoutSec 3
        if ($resp.StatusCode -eq 200) {
            Write-Host "  [OK] Direct API Health ($BackendPort): $($resp.Content)" -ForegroundColor Green
            $healthy = $true
            break
        }
    } catch {}
}
if (-not $healthy) {
    Write-Warning "API did not answer health check within 60s. Check $logDir\api.log"
} else {
    try {
        $proxyResp = Invoke-WebRequest -Uri "http://127.0.0.1:$PublicPort/api/v1/health" -UseBasicParsing -TimeoutSec 5
        Write-Host "  [OK] Caddy Proxy Health ($PublicPort): $($proxyResp.Content)" -ForegroundColor Green
    } catch {
        Write-Warning "Caddy proxy check on :$PublicPort failed: $($_.Exception.Message)"
    }
    try {
        $devCheck = Invoke-WebRequest -Uri "http://127.0.0.1:$BackendPort/api/v1/dev/status" -UseBasicParsing -TimeoutSec 3
        Write-Warning "SECURITY ALERT: /api/v1/dev/status returned $($devCheck.StatusCode)!"
    } catch {
        Write-Host "  [OK] /api/v1/dev/status is properly disabled in prod." -ForegroundColor Green
    }
}

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host "  DEPLOY COMPLETE — Commit $commitHash" -ForegroundColor Green
Write-Host "  Live URL : http://43.225.195.200:$PublicPort/login" -ForegroundColor White
if ($adminPassword) {
    Write-Host "  Initial Admin Email    : $AdminEmail" -ForegroundColor Yellow
    Write-Host "  Initial Admin Password : $adminPassword" -ForegroundColor Yellow
    Write-Host "  (Also saved in $cfgDir\INITIAL_CREDENTIALS.txt)" -ForegroundColor DarkGray
}
Write-Host "==========================================================" -ForegroundColor Green
