#Requires -Version 7.0
#Requires -RunAsAdministrator
<#
.SYNOPSIS
    Clean, repeatable native Windows Server production deployment for QPack (https://qpack.sarvbiolabs.com) on SARV-PC.
.DESCRIPTION
    - Safely stops ONLY QPack (and legacy ESYCOD) API processes/tasks — never touches Jenkins, NCS, Pharma ERP/IMP, Gaushala, Exhibition Portal, or live Caddy.
    - Optionally wipes & recreates PostgreSQL database `qpack_prod` (and drops legacy `esycod_prod`), rotating DB password and Java 25 Ed25519 QR signing keys.
    - Pulls latest `main`, builds Spring Boot 4.2 JAR (Java 25) and Vite 8.4 frontend (`MaxPhase=5`, `DebugMode=false`, `EnableRecorder=false`).
    - Writes hardened `C:\qpack\config\application.properties` with true HTTPS flags (`Secure` session/CSRF cookies + HSTS) and locked ACLs.
    - Writes `C:\qpack\qpack.caddy` for `qpack.sarvbiolabs.com` (automatic Let's Encrypt TLS 1.3 + HTTP->HTTPS redirect + HSTS + SPA `/verify/$sscc`), removes legacy `esycod.caddy` import, validates, and reloads Caddy with zero downtime.
    - Registers clean direct `jdk-25.0.5.1\bin\java.exe` Scheduled Task `qpack-api` + daily 02:00 AM `pg_dump` task `qpack-pg-backup`.
    - Runs live internal + HTTPS health and security probes.
.EXAMPLE
    # Full wipe, key rotation & fresh HTTPS deploy at https://qpack.sarvbiolabs.com
    .\deploy-qpack-windows-server.ps1 -WipeDatabase
.EXAMPLE
    # Routine zero-wipe code update (keeps DB & Ed25519 keys intact)
    .\deploy-qpack-windows-server.ps1
#>

[CmdletBinding()]
param(
    [string]$Domain       = "qpack.sarvbiolabs.com",
    [string]$InstallRoot  = "C:\qpack",
    [string]$RepoUrl      = "https://github.com/ItsRudraksh/sarv-esycod-nextgen.git",
    [string]$Branch       = "main",
    [string]$JavaExe      = "C:\Program Files\Java\jdk-25.0.5.1\bin\java.exe",
    [string]$CaddyExe     = "C:\caddy\caddy.exe",
    [string]$Caddyfile    = "C:\caddy\Caddyfile",
    [int]   $BackendPort  = 18088,
    [string]$DbName       = "qpack_prod",
    [string]$DbUser       = "qpack_app",
    [string]$PgSuperUser  = "postgres",
    [string]$AdminEmail   = "itsupport@sarvbiolabs.com",
    [ValidateRange(1, 5)]
    [int]   $MaxPhase     = 5,
    [switch]$WipeDatabase,
    [switch]$EnableSwagger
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

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  QPack — Native Windows Server Production Deploy (HTTPS)" -ForegroundColor Cyan
Write-Host "  Domain : https://$Domain" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

if (-not (Test-Path $JavaExe))  { throw "Java 25 executable not found at $JavaExe" }
if (-not (Test-Path $CaddyExe)) { throw "Caddy executable not found at $CaddyExe" }
$psqlExe   = Find-PsqlExe
$pgDumpExe = Find-PgDumpExe
Ensure-Pnpm

# Pre-flight DNS verification (non-blocking warning so deploy still finishes while DNS propagates)
try {
    $dns = Resolve-DnsName -Name $Domain -Type A -ErrorAction Stop | Where-Object { $_.QueryType -eq 'A' } | Select-Object -First 1
    if ($dns) {
        Write-Host "  [DNS] $Domain -> $($dns.IPAddress)" -ForegroundColor Green
    }
} catch {
    Write-Warning "DNS A record for '$Domain' is not resolving yet. Caddy will issue the Let's Encrypt certificate as soon as DNS points to 43.225.195.200."
}

$srcDir    = Join-Path $InstallRoot "src"
$webDir    = Join-Path $InstallRoot "web"
$cfgDir    = Join-Path $InstallRoot "config"
$logDir    = Join-Path $InstallRoot "logs"
$dataDir   = Join-Path $InstallRoot "data\qr-proofs"
$backupDir = Join-Path $InstallRoot "backups"
$propsFile = Join-Path $cfgDir "application.properties"
$jarPath   = Join-Path $InstallRoot "app.jar"
$caddyPart = Join-Path $InstallRoot "qpack.caddy"

New-Item -ItemType Directory -Path $InstallRoot, $cfgDir, $logDir, $dataDir, $backupDir -Force | Out-Null

# 1. Stop ONLY QPack & legacy ESYCOD API processes/tasks (never touch Jenkins, NCS, Pharma ERP/IMP, Gaushala, Exhibition Portal, or Caddy)
Write-Host "`n[1/7] Stopping QPack & legacy ESYCOD API processes/tasks..." -ForegroundColor Yellow
foreach ($tName in @("qpack-api", "esycod-api")) {
    $t = Get-ScheduledTask -TaskName $tName -ErrorAction SilentlyContinue
    if ($t) {
        Stop-ScheduledTask -TaskName $tName -ErrorAction SilentlyContinue
        if ($tName -eq "esycod-api") {
            Unregister-ScheduledTask -TaskName "esycod-api" -Confirm:$false -ErrorAction SilentlyContinue
            Write-Host "  [OK] Unregistered legacy task 'esycod-api'." -ForegroundColor DarkYellow
        }
    }
}
foreach ($oldBk in @("esycod-pg-backup")) {
    if (Get-ScheduledTask -TaskName $oldBk -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $oldBk -Confirm:$false -ErrorAction SilentlyContinue
    }
}
$targetJarPattern = [regex]::Escape($jarPath) + "|" + [regex]::Escape("C:\esycod\app.jar")
Get-CimInstance Win32_Process -Filter "Name = 'java.exe'" | Where-Object {
    $_.CommandLine -and $_.CommandLine -match $targetJarPattern
} | ForEach-Object {
    Write-Host "  Stopping QPack/ESYCOD PID $($_.ProcessId)..." -ForegroundColor DarkYellow
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Seconds 2

# 2. Wipe & recreate PostgreSQL DB + fresh secrets if -WipeDatabase (or first install)
$needFreshConfig = $WipeDatabase -or (-not (Test-Path $propsFile))
$dbPassword    = $null
$adminPassword = $null
$keyId         = "sarv-qpack-ed25519-$(Get-Date -Format 'yyyyMMdd')"

if ($WipeDatabase) {
    Write-Host "`n[2/7] Wiping & recreating PostgreSQL database '$DbName' (+ dropping legacy 'esycod_prod')..." -ForegroundColor Yellow
    if (-not $env:PGPASSWORD) {
        $secPg = Read-Host "Enter PostgreSQL superuser ('$PgSuperUser') password" -AsSecureString
        $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
            [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPg)
        )
    }
    $dbPassword = New-RandomSecret -Length 32
    $sql = @"
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('$DbName', 'esycod_prod') AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS esycod_prod;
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
    $tmpSql = Join-Path $env:TEMP "qpack_wipe.sql"
    $sql | Set-Content -Path $tmpSql -Encoding UTF8
    try {
        & $psqlExe -h 127.0.0.1 -U $PgSuperUser -d postgres -v ON_ERROR_STOP=1 -f $tmpSql
        if ($LASTEXITCODE -ne 0) { throw "PostgreSQL wipe/recreate failed." }
    } finally {
        Remove-Item $tmpSql -Force -ErrorAction SilentlyContinue
    }

    Remove-Item (Join-Path $dataDir "*") -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item (Join-Path $logDir "*")  -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "  [OK] Fresh empty database '$DbName' created and legacy DB/proofs/logs cleared." -ForegroundColor Green
} else {
    Write-Host "`n[2/7] Keeping existing database '$DbName' and config intact." -ForegroundColor Cyan
}

if ($needFreshConfig) {
    if (-not $dbPassword) { throw "Cannot generate fresh application.properties without -WipeDatabase." }
    $keys          = New-Ed25519Keypair -JavaBin $JavaExe
    $adminPassword = "SarvProd!" + (New-RandomSecret -Length 14)
    $swaggerFlag   = if ($EnableSwagger) { "true" } else { "false" }

    @"
# QPack Production Configuration — https://$Domain (Generated $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
spring.datasource.url=jdbc:postgresql://127.0.0.1:5432/$DbName
spring.datasource.username=$DbUser
spring.datasource.password=$dbPassword

# Persistent Ed25519 QR Signing Keypair (NEVER lose or rotate without archival)
qpack.qr.key-id=$keyId
qpack.qr.private-key-base64=$($keys.Private)
qpack.qr.public-key-base64=$($keys.Public)
qpack.storage.proof-dir=$($dataDir -replace '\\','/')

# Internal bind behind Caddy automatic HTTPS reverse proxy
server.address=127.0.0.1
server.port=$BackendPort
server.forward-headers-strategy=framework

# True HTTPS transport hardening (behind Caddy TLS 1.3 on https://$Domain)
server.servlet.session.cookie.secure=true
qpack.security.csrf-cookie-secure=true
qpack.security.hsts-enabled=true

# Swagger API Docs (OFF in production by default)
springdoc.swagger-ui.enabled=$swaggerFlag
springdoc.api-docs.enabled=$swaggerFlag

# One-time initial ADMIN bootstrap (only runs when users table is empty; remove after first login)
qpack.bootstrap.admin-email=$AdminEmail
qpack.bootstrap.admin-name=IT Support Admin
qpack.bootstrap.admin-password=$adminPassword
"@ | Set-Content -Path $propsFile -Encoding UTF8

    & icacls $cfgDir /inheritance:r /grant:r "SYSTEM:(OI)(CI)F" "Administrators:(OI)(CI)F" | Out-Null

    $credNote = Join-Path $cfgDir "INITIAL_CREDENTIALS.txt"
    @"
QPack Fresh Production Credentials ($(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
======================================================================
Web URL       : https://$Domain/login
Admin Email   : $AdminEmail
Admin Password: $adminPassword
QR Key ID     : $keyId
DB Name / User: $DbName / $DbUser

SECURITY NOTE: After logging in and changing your password (or creating staff accounts),
delete this file and remove qpack.bootstrap.admin-password from application.properties.
"@ | Set-Content -Path $credNote -Encoding UTF8
    Write-Host "  [OK] Hardened HTTPS application.properties & fresh Ed25519 keypair written (ACL locked)." -ForegroundColor Green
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

# 5. Write true HTTPS Caddy snippet & reload Caddy cleanly (zero downtime for other apps!)
Write-Host "`n[6/7] Updating $caddyPart (automatic Let's Encrypt HTTPS) and reloading Caddy..." -ForegroundColor Yellow
@"
$Domain {
    encode zstd gzip

    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Referrer-Policy "strict-origin-when-cross-origin"
        Permissions-Policy "camera=(self), microphone=(), geolocation=()"
        -Server
        -X-Powered-By
    }

    # Reverse-proxy Backend API (including /api/v1/public/verify/*) to Spring Boot 4.2
    handle /api/* {
        reverse_proxy 127.0.0.1:$BackendPort
    }

    # Block external access to Spring Boot Actuator endpoints
    handle /actuator/* {
        respond 404
    }

    # Never cache PWA service worker or manifest
    @pwaControl {
        path /sw.js /registerSW.js /manifest.webmanifest
    }
    header @pwaControl Cache-Control "no-cache, no-store, must-revalidate"

    @pwaManifest {
        path /manifest.webmanifest
    }
    header @pwaManifest Content-Type "application/manifest+json; charset=utf-8"

    # Immutable cache for Vite hashed static assets
    @hashedAssets {
        path /assets/*
    }
    header @hashedAssets Cache-Control "public, max-age=31536000, immutable"

    # Serve QPack React SPA (including /verify/$sscc public QR verification page)
    handle {
        root * $($webDir -replace '\\','/')
        try_files {path} /index.html
        file_server
    }
}
"@ | Set-Content -Path $caddyPart -Encoding UTF8

# Update C:\caddy\Caddyfile: remove legacy esycod.caddy import and ensure qpack.caddy import exists
$mainLines = Get-Content $Caddyfile | Where-Object { $_ -notmatch "esycod\.caddy" }
$hasQpack  = $mainLines | Where-Object { $_ -match "qpack\.caddy" }
if (-not $hasQpack) {
    $mainLines += ""
    $mainLines += "import $($caddyPart -replace '\\','/')"
}
$mainLines | Set-Content -Path $Caddyfile -Encoding UTF8

& $CaddyExe validate --config $Caddyfile
if ($LASTEXITCODE -ne 0) { throw "Caddyfile validation failed! Aborting reload." }
& $CaddyExe reload --config $Caddyfile
if ($LASTEXITCODE -ne 0) { Write-Warning "Caddy reload returned non-zero; verify Caddy process manually." }
else { Write-Host "  [OK] Caddy validated & reloaded with zero downtime for https://$Domain." -ForegroundColor Green }

# 6. Register clean direct jdk-25 Scheduled Task + Daily 02:00 AM pg_dump backup
Write-Host "`n[7/7] Registering 'qpack-api' service task + daily PostgreSQL backup task..." -ForegroundColor Yellow
$apiArgs   = "-Xms256m -Xmx1g -jar `"$jarPath`" --spring.profiles.active=prod --spring.config.additional-location=file:$($cfgDir -replace '\\','/')/ --logging.file.name=$($logDir -replace '\\','/')/api.log"
$action    = New-ScheduledTaskAction -Execute $JavaExe -Argument $apiArgs -WorkingDirectory $InstallRoot
$trigger   = New-ScheduledTaskTrigger -AtStartup
$settings  = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName "qpack-api" -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName "qpack-api"

$backupScript = Join-Path $InstallRoot "backup-qpack-db.ps1"
@"
`$ErrorActionPreference = 'Stop'
`$props = Get-Content '$propsFile' | Where-Object { `$_ -match '^spring\.datasource\.password=' }
`$env:PGPASSWORD = (`$props -split '=', 2)[1].Trim()
`$file = Join-Path '$backupDir' ("qpack_prod_" + (Get-Date -Format 'yyyyMMdd_HHmmss') + ".dump")
& '$pgDumpExe' -h 127.0.0.1 -U '$DbUser' -Fc -f `$file '$DbName'
Get-ChildItem '$backupDir' -Filter '*.dump' | Where-Object { `$_.LastWriteTime -lt (Get-Date).AddDays(-30) } | Remove-Item -Force
"@ | Set-Content -Path $backupScript -Encoding UTF8

$bkAction  = New-ScheduledTaskAction -Execute "pwsh.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$backupScript`""
$bkTrigger = New-ScheduledTaskTrigger -Daily -At 2:00AM
Register-ScheduledTask -TaskName "qpack-pg-backup" -Action $bkAction -Trigger $bkTrigger -Principal $principal -Force | Out-Null

# Live verification poll (up to 60s)
Write-Host "`nWaiting for QPack API on 127.0.0.1:$BackendPort ..." -ForegroundColor Cyan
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
        $httpsResp = Invoke-WebRequest -Uri "https://$Domain/api/v1/health" -UseBasicParsing -TimeoutSec 10
        Write-Host "  [OK] Public HTTPS Health (https://$Domain): $($httpsResp.Content)" -ForegroundColor Green
    } catch {
        Write-Warning "HTTPS probe to https://$Domain/api/v1/health failed ($($_.Exception.Message)). If you just added the DNS A record, wait 1-3 minutes for DNS + Let's Encrypt ACME issuance and test again."
    }
    try {
        $devCheck = Invoke-WebRequest -Uri "http://127.0.0.1:$BackendPort/api/v1/dev/status" -UseBasicParsing -TimeoutSec 3
        Write-Warning "SECURITY ALERT: /api/v1/dev/status returned $($devCheck.StatusCode)!"
    } catch {
        Write-Host "  [OK] /api/v1/dev/status is properly disabled in prod." -ForegroundColor Green
    }
}

Write-Host "`n=================================================================" -ForegroundColor Green
Write-Host "  QPACK DEPLOY COMPLETE — Commit $commitHash" -ForegroundColor Green
Write-Host "  Live HTTPS URL : https://$Domain/login" -ForegroundColor White
if ($adminPassword) {
    Write-Host "  Initial Admin Email    : $AdminEmail" -ForegroundColor Yellow
    Write-Host "  Initial Admin Password : $adminPassword" -ForegroundColor Yellow
    Write-Host "  (Also saved in $cfgDir\INITIAL_CREDENTIALS.txt)" -ForegroundColor DarkGray
}
Write-Host "=================================================================" -ForegroundColor Green
