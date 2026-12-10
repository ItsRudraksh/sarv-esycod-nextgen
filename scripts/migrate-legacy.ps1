#Requires -Version 7.0
<#
.SYNOPSIS
    Deterministic Legacy MySQL-to-PostgreSQL ETL Migration Script for ESYCOD NextGen.

.DESCRIPTION
    Native Windows 10/11 PowerShell 7+ ETL pipeline (zero Docker, zero WSL).
    Cleans legacy HTML/XSS payloads from products.name & products.storage, normalizes
    UPIC codes to canonical 19-char ^[A-Z0-9]{19}$, validates container weight math
    (Net = Gross - Tare to 4 decimal places), and streams 162,159+ legacy activity_logs
    into PostgreSQL audit_events via chunked psql \copy.

    Defaults to -DryRun ($true). When run without -ExportDir in DryRun mode, executes a
    built-in deterministic self-test on representative dirty legacy records and writes
    etl-reconciliation-report.json.

.PARAMETER DryRun
    Runs transformations, validations, and reconciliation reporting without mutating PostgreSQL.
    Defaults to $true unless -Apply is specified.

.PARAMETER Apply
    Applies validated transformations and chunked \copy loads to PostgreSQL via psql.

.PARAMETER ExportDir
    Directory containing legacy MySQL CSV/JSON exports (products, batch_containers, activity_logs).

.PARAMETER PgConnectionString
    Optional PostgreSQL libpq connection string (e.g. "host=localhost port=5432 dbname=esycod_prod user=esycod_app").
    Falls back to environment variables DB_HOST, DB_PORT, DB_NAME, DB_USERNAME, DB_PASSWORD.

.PARAMETER ReportPath
    Output path for the JSON reconciliation report (default: etl-reconciliation-report.json).

.PARAMETER AuditChunkSize
    Number of rows per chunk for streaming activity_logs -> audit_events via psql \copy (default: 10000).
#>
[CmdletBinding()]
param(
    [switch]$DryRun = $true,
    [switch]$Apply,
    [string]$ExportDir = "",
    [string]$PgConnectionString = "",
    [string]$ReportPath = "etl-reconciliation-report.json",
    [ValidateRange(500, 100000)]
    [int]$AuditChunkSize = 10000
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$EffectiveDryRun = if ($Apply.IsPresent) { $false } else { [bool]$DryRun }

function Remove-LegacyHtmlTags {
    [CmdletBinding()]
    [OutputType([string])]
    param(
        [AllowNull()]
        [AllowEmptyString()]
        [string]$InputText
    )

    if ($null -eq $InputText) {
        return $null
    }

    $cleaned = $InputText
    # Strip <script>...</script> and <style>...</style> blocks completely (case-insensitive, singleline)
    $cleaned = [regex]::Replace($cleaned, '(?is)<\s*(script|style)\b[^>]*>.*?<\s*/\s*\1\s*>', ' ')
    # Strip all remaining HTML tags (preserves safe math like "Store < 25°C")
    $cleaned = [regex]::Replace($cleaned, '(?i)<\s*/?\s*[a-z!][a-z0-9:-]*(\s[^>]*)?>', ' ')
    # Strip dangerous URI schemes if present outside tags
    $cleaned = [regex]::Replace($cleaned, '(?i)(javascript|vbscript)\s*:|data\s*:\s*text/html', '')
    # Decode common legacy HTML entities
    $cleaned = [System.Net.WebUtility]::HtmlDecode($cleaned)
    # Collapse consecutive whitespace and trim
    $cleaned = [regex]::Replace($cleaned, '\s+', ' ').Trim()

    return $cleaned
}

function Format-CanonicalUpic {
    [CmdletBinding()]
    param(
        [AllowNull()]
        [AllowEmptyString()]
        [string]$RawUpic
    )

    if ([string]::IsNullOrWhiteSpace($RawUpic)) {
        return [pscustomobject]@{
            Raw        = $RawUpic
            Canonical  = $null
            IsValid    = $false
            Reason     = 'UPIC is null or empty'
        }
    }

    # Uppercase and remove whitespace/hyphens/underscores from legacy GTIN/UPIC strings
    $normalized = ([regex]::Replace($RawUpic.Trim().ToUpperInvariant(), '[\s\-_]+', ''))
    $isValid = $normalized -match '^[A-Z0-9]{19}$'

    return [pscustomobject]@{
        Raw        = $RawUpic
        Canonical  = $normalized
        IsValid    = $isValid
        Reason     = if ($isValid) { 'OK' } else { "Normalized value '$normalized' (length $($normalized.Length)) does not match ^[A-Z0-9]{19}$" }
    }
}

function Test-ContainerWeightMath {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)]
        [decimal]$GrossWeight,
        [Parameter(Mandatory)]
        [decimal]$TareWeight,
        [Parameter(Mandatory)]
        [decimal]$NetWeight
    )

    $gross4 = [Math]::Round($GrossWeight, 4, [MidpointRounding]::AwayFromZero)
    $tare4  = [Math]::Round($TareWeight, 4, [MidpointRounding]::AwayFromZero)
    $net4   = [Math]::Round($NetWeight, 4, [MidpointRounding]::AwayFromZero)
    $expectedNet4 = [Math]::Round($gross4 - $tare4, 4, [MidpointRounding]::AwayFromZero)
    $delta4 = [Math]::Round($net4 - $expectedNet4, 4, [MidpointRounding]::AwayFromZero)

    $reasons = [System.Collections.Generic.List[string]]::new()
    if ($tare4 -lt 0) { $reasons.Add('TareWeight < 0') }
    if ($gross4 -lt $tare4) { $reasons.Add('GrossWeight < TareWeight') }
    if ($net4 -lt 0) { $reasons.Add('NetWeight < 0') }
    if ($expectedNet4 -ne $net4) {
        $reasons.Add("Net mismatch: expected $expectedNet4 (Gross $gross4 - Tare $tare4), got $net4 (delta $delta4)")
    }

    return [pscustomobject]@{
        GrossWeight = $gross4
        TareWeight  = $tare4
        NetWeight   = $net4
        ExpectedNet = $expectedNet4
        Delta       = $delta4
        IsValid     = ($reasons.Count -eq 0)
        Reason      = if ($reasons.Count -eq 0) { 'OK' } else { ($reasons -join '; ') }
    }
}

function Resolve-PgConnectionArgs {
    param([string]$ConnectionString)

    if (-not [string]::IsNullOrWhiteSpace($ConnectionString)) {
        return @($ConnectionString)
    }

    $dbHost = if ($env:DB_HOST) { $env:DB_HOST } else { '127.0.0.1' }
    $dbPort = if ($env:DB_PORT) { $env:DB_PORT } else { '5432' }
    $dbName = if ($env:DB_NAME) { $env:DB_NAME } else { 'esycod_prod' }
    $dbUser = if ($env:DB_USERNAME) { $env:DB_USERNAME } else { 'esycod_app' }

    if ($env:DB_PASSWORD -and -not $env:PGPASSWORD) {
        $env:PGPASSWORD = $env:DB_PASSWORD
    }

    return @('-h', $dbHost, '-p', $dbPort, '-d', $dbName, '-U', $dbUser)
}

function Read-LegacyDataset {
    param(
        [string]$Directory,
        [string]$BaseName
    )

    $csvPath  = Join-Path $Directory "$BaseName.csv"
    $jsonPath = Join-Path $Directory "$BaseName.json"

    if (Test-Path -LiteralPath $csvPath) {
        return @(Import-Csv -LiteralPath $csvPath)
    }
    if (Test-Path -LiteralPath $jsonPath) {
        $parsed = Get-Content -LiteralPath $jsonPath -Raw | ConvertFrom-Json
        return @($parsed)
    }
    return @()
}

function ConvertTo-CsvField {
    param([AllowNull()][object]$Value)

    if ($null -eq $Value) {
        return ''
    }
    $str = [string]$Value
    if ($str.Contains('"') -or $str.Contains(',') -or $str.Contains("`n") -or $str.Contains("`r")) {
        return '"' + $str.Replace('"', '""') + '"'
    }
    return $str
}

function Invoke-AuditEventsChunkedArchive {
    [CmdletBinding()]
    param(
        [string]$ActivityLogsCsvPath,
        [int]$ChunkSize,
        [bool]$IsDryRun,
        [string[]]$PsqlBaseArgs
    )

    $summary = [ordered]@{
        source_file      = $ActivityLogsCsvPath
        chunk_size       = $ChunkSize
        total_rows       = 0
        chunks_processed = 0
        rows_loaded      = 0
        rows_skipped     = 0
        mode             = if ($IsDryRun) { 'dry-run' } else { 'apply' }
    }

    if (-not (Test-Path -LiteralPath $ActivityLogsCsvPath)) {
        return [pscustomobject]$summary
    }

    $tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("esycod-audit-etl-" + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tempDir -Force | Out-Null

    try {
        $reader = [System.IO.StreamReader]::new($ActivityLogsCsvPath, [System.Text.Encoding]::UTF8)
        try {
            $headerLine = $reader.ReadLine()
            if ([string]::IsNullOrWhiteSpace($headerLine)) {
                return [pscustomobject]$summary
            }

            $chunkIndex = 0
            $buffer = [System.Collections.Generic.List[string]]::new($ChunkSize)

            $flushChunk = {
                param([int]$Idx, [System.Collections.Generic.List[string]]$Lines)
                if ($Lines.Count -eq 0) { return }

                $chunkFile = Join-Path $tempDir ("audit_chunk_{0:D5}.csv" -f $Idx)
                $outLines = [System.Collections.Generic.List[string]]::new($Lines.Count + 1)
                $outLines.Add('actor_email,actor_name,entity_type,entity_id,action,before_state,after_state,ip_address,user_agent,request_id,created_at')

                $parsedRows = ($headerLine + "`n" + ($Lines -join "`n")) | ConvertFrom-Csv
                foreach ($row in $parsedRows) {
                    $actorEmail = if ($row.PSObject.Properties['actor_email'] -and $row.actor_email) { $row.actor_email } elseif ($row.PSObject.Properties['user_email'] -and $row.user_email) { $row.user_email } else { 'legacy-migration@sarvbiolabs.com' }
                    $actorName  = Remove-LegacyHtmlTags (if ($row.PSObject.Properties['actor_name'] -and $row.actor_name) { $row.actor_name } elseif ($row.PSObject.Properties['causer_name'] -and $row.causer_name) { $row.causer_name } else { 'Legacy System User' })
                    $entityType = if ($row.PSObject.Properties['entity_type'] -and $row.entity_type) { $row.entity_type } elseif ($row.PSObject.Properties['subject_type'] -and $row.subject_type) { $row.subject_type } else { 'LEGACY_EVENT' }
                    $entityId   = if ($row.PSObject.Properties['entity_id'] -and $row.entity_id) { $row.entity_id } elseif ($row.PSObject.Properties['subject_id'] -and $row.subject_id) { $row.subject_id } else { '0' }
                    $action     = if ($row.PSObject.Properties['action'] -and $row.action) { $row.action } elseif ($row.PSObject.Properties['description'] -and $row.description) { Remove-LegacyHtmlTags $row.description } else { 'LEGACY_LOG' }
                    $beforeJson = if ($row.PSObject.Properties['before_state'] -and $row.before_state) { $row.before_state } else { '' }
                    $afterJson  = if ($row.PSObject.Properties['after_state'] -and $row.after_state) { $row.after_state } elseif ($row.PSObject.Properties['properties'] -and $row.properties) { $row.properties } else { '' }
                    $ipAddress  = if ($row.PSObject.Properties['ip_address'] -and $row.ip_address) { $row.ip_address } else { '' }
                    $userAgent  = if ($row.PSObject.Properties['user_agent'] -and $row.user_agent) { Remove-LegacyHtmlTags $row.user_agent } else { '' }
                    $requestId  = if ($row.PSObject.Properties['request_id'] -and $row.request_id) { $row.request_id } else { '' }
                    $createdAt  = if ($row.PSObject.Properties['created_at'] -and $row.created_at) { $row.created_at } else { (Get-Date).ToUniversalTime().ToString('o') }

                    $csvRow = @(
                        (ConvertTo-CsvField $actorEmail),
                        (ConvertTo-CsvField $actorName),
                        (ConvertTo-CsvField $entityType),
                        (ConvertTo-CsvField $entityId),
                        (ConvertTo-CsvField $action),
                        (ConvertTo-CsvField $beforeJson),
                        (ConvertTo-CsvField $afterJson),
                        (ConvertTo-CsvField $ipAddress),
                        (ConvertTo-CsvField $userAgent),
                        (ConvertTo-CsvField $requestId),
                        (ConvertTo-CsvField $createdAt)
                    ) -join ','
                    $outLines.Add($csvRow)
                }

                if (-not $IsDryRun) {
                    [System.IO.File]::WriteAllLines($chunkFile, $outLines, [System.Text.UTF8Encoding]::new($false))
                    $escapedChunkPath = $chunkFile.Replace('\', '/').Replace("'", "''")
                    $copyCmd = "\copy audit_events (actor_email, actor_name, entity_type, entity_id, action, before_state, after_state, ip_address, user_agent, request_id, created_at) FROM '$escapedChunkPath' WITH (FORMAT csv, HEADER true, NULL '')"
                    $psqlArgs = @($PsqlBaseArgs + @('-v', 'ON_ERROR_STOP=1', '-c', $copyCmd))
                    & psql @psqlArgs
                    if ($LASTEXITCODE -ne 0) {
                        throw "psql \copy failed on audit_events chunk $Idx (exit code $LASTEXITCODE)."
                    }
                    Remove-Item -LiteralPath $chunkFile -Force -ErrorAction SilentlyContinue
                    $summary.rows_loaded += $Lines.Count
                }

                $summary.chunks_processed += 1
                $Lines.Clear()
            }

            while ($null -ne ($line = $reader.ReadLine())) {
                if ([string]::IsNullOrWhiteSpace($line)) {
                    $summary.rows_skipped += 1
                    continue
                }
                $summary.total_rows += 1
                $buffer.Add($line)
                if ($buffer.Count -ge $ChunkSize) {
                    $chunkIndex += 1
                    & $flushChunk $chunkIndex $buffer
                }
            }

            if ($buffer.Count -gt 0) {
                $chunkIndex += 1
                & $flushChunk $chunkIndex $buffer
            }
        }
        finally {
            $reader.Dispose()
        }
    }
    finally {
        Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
    }

    return [pscustomobject]$summary
}

# ==============================================================================
# MAIN EXECUTION
# ==============================================================================
$startedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
$modeLabel = if ($EffectiveDryRun) { 'DRY-RUN' } else { 'APPLY' }

Write-Host "=== ESYCOD NextGen Legacy MySQL -> PostgreSQL ETL ($modeLabel) ===" -ForegroundColor Cyan

if (-not $EffectiveDryRun) {
    if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
        throw "psql executable not found on PATH. Install PostgreSQL 18 client tools natively on Windows before running -Apply."
    }
    if ([string]::IsNullOrWhiteSpace($ExportDir) -or -not (Test-Path -LiteralPath $ExportDir)) {
        throw "-Apply requires a valid -ExportDir containing legacy MySQL CSV/JSON exports."
    }
}

$psqlBaseArgs = Resolve-PgConnectionArgs -ConnectionString $PgConnectionString

$productResults   = [System.Collections.Generic.List[object]]::new()
$containerResults = [System.Collections.Generic.List[object]]::new()
$anomalies        = [System.Collections.Generic.List[object]]::new()
$selfTestMode     = $false
$auditSummary     = $null

if ([string]::IsNullOrWhiteSpace($ExportDir)) {
    # Built-in self-test dry-run mode when no export directory is supplied
    $selfTestMode = $true
    Write-Host "No -ExportDir supplied; running built-in deterministic self-test in Dry-Run mode..." -ForegroundColor Yellow

    $sampleProducts = @(
        [pscustomobject]@{
            id      = 25
            name    = 'Paracetamol IP <span style="color:red">(Legacy #25)</span>'
            storage = 'Store &lt; 25°C <script>alert(1)</script> in dry place'
            gtin    = 'aaics-6960q-01qx9-3n95'
        },
        [pscustomobject]@{
            id      = 27
            name    = 'Azithromycin Dihydrate <img src=x onerror=alert(1)> Grade A'
            storage = '<b>Keep tightly closed</b> below 30°C'
            gtin    = 'AAICS6960Q01QX93N96'
        },
        [pscustomobject]@{
            id      = 99
            name    = 'Invalid UPIC Sample'
            storage = 'Ambient'
            gtin    = 'SHORT-UPIC-123'
        }
    )

    $sampleContainers = @(
        [pscustomobject]@{ container_no = 1; gross_weight = [decimal]28.4500; tare_weight = [decimal]3.4500; net_weight = [decimal]25.0000 },
        [pscustomobject]@{ container_no = 2; gross_weight = [decimal]15.1234; tare_weight = [decimal]1.1234; net_weight = [decimal]14.0000 },
        [pscustomobject]@{ container_no = 3; gross_weight = [decimal]20.0000; tare_weight = [decimal]2.5000; net_weight = [decimal]17.4000 }
    )

    foreach ($p in $sampleProducts) {
        $cleanName    = Remove-LegacyHtmlTags $p.name
        $cleanStorage = Remove-LegacyHtmlTags $p.storage
        $upicCheck    = Format-CanonicalUpic $p.gtin

        if (-not $upicCheck.IsValid) {
            $anomalies.Add([pscustomobject]@{
                entity = 'products'
                id     = $p.id
                issue  = $upicCheck.Reason
            })
        }

        $productResults.Add([pscustomobject]@{
            legacy_id        = $p.id
            raw_name         = $p.name
            sanitized_name   = $cleanName
            sanitized_storage = $cleanStorage
            canonical_upic   = $upicCheck.Canonical
            upic_valid       = $upicCheck.IsValid
            html_stripped    = ($p.name -ne $cleanName) -or ($p.storage -ne $cleanStorage)
        })
    }

    foreach ($c in $sampleContainers) {
        $math = Test-ContainerWeightMath -GrossWeight $c.gross_weight -TareWeight $c.tare_weight -NetWeight $c.net_weight
        if (-not $math.IsValid) {
            $anomalies.Add([pscustomobject]@{
                entity = 'batch_containers'
                id     = $c.container_no
                issue  = $math.Reason
            })
        }
        $containerResults.Add([pscustomobject]@{
            container_no = $c.container_no
            gross_weight = $math.GrossWeight
            tare_weight  = $math.TareWeight
            net_weight   = $math.NetWeight
            expected_net = $math.ExpectedNet
            valid        = $math.IsValid
            reason       = $math.Reason
        })
    }

    $simulatedLegacyAuditCount = 162159
    $auditSummary = [pscustomobject][ordered]@{
        source_file      = '<self-test-simulation>'
        chunk_size       = $AuditChunkSize
        total_rows       = $simulatedLegacyAuditCount
        chunks_processed = [int][Math]::Ceiling($simulatedLegacyAuditCount / [double]$AuditChunkSize)
        rows_loaded      = 0
        rows_skipped     = 0
        mode             = 'dry-run-self-test'
    }
}
else {
    if (-not (Test-Path -LiteralPath $ExportDir)) {
        throw "Export directory not found: $ExportDir"
    }

    # 1. Products (HTML sanitization + Canonical UPIC validation)
    $rawProducts = Read-LegacyDataset -Directory $ExportDir -BaseName 'products'
    foreach ($p in $rawProducts) {
        $rawName    = if ($p.PSObject.Properties['name']) { [string]$p.name } else { '' }
        $rawStorage = if ($p.PSObject.Properties['storage']) { [string]$p.storage } else { '' }
        $rawUpic    = if ($p.PSObject.Properties['upic']) { [string]$p.upic } elseif ($p.PSObject.Properties['gtin']) { [string]$p.gtin } else { '' }
        $legacyId   = if ($p.PSObject.Properties['id']) { $p.id } else { $null }

        $cleanName    = Remove-LegacyHtmlTags $rawName
        $cleanStorage = Remove-LegacyHtmlTags $rawStorage
        $upicCheck    = Format-CanonicalUpic $rawUpic

        if (-not $upicCheck.IsValid) {
            $anomalies.Add([pscustomobject]@{
                entity = 'products'
                id     = $legacyId
                issue  = $upicCheck.Reason
            })
        }

        $productResults.Add([pscustomobject]@{
            legacy_id         = $legacyId
            sanitized_name    = $cleanName
            sanitized_storage = $cleanStorage
            canonical_upic    = $upicCheck.Canonical
            upic_valid        = $upicCheck.IsValid
            html_stripped     = ($rawName -ne $cleanName) -or ($rawStorage -ne $cleanStorage)
        })
    }

    # 2. Batch Containers (4-decimal Net = Gross - Tare reconciliation)
    $rawContainers = Read-LegacyDataset -Directory $ExportDir -BaseName 'batch_containers'
    foreach ($c in $rawContainers) {
        $cid   = if ($c.PSObject.Properties['id']) { $c.id } elseif ($c.PSObject.Properties['container_no']) { $c.container_no } else { $null }
        $gross = [decimal]$c.gross_weight
        $tare  = [decimal]$c.tare_weight
        $net   = [decimal]$c.net_weight

        $math = Test-ContainerWeightMath -GrossWeight $gross -TareWeight $tare -NetWeight $net
        if (-not $math.IsValid) {
            $anomalies.Add([pscustomobject]@{
                entity = 'batch_containers'
                id     = $cid
                issue  = $math.Reason
            })
        }

        $containerResults.Add([pscustomobject]@{
            id           = $cid
            gross_weight = $math.GrossWeight
            tare_weight  = $math.TareWeight
            net_weight   = $math.NetWeight
            expected_net = $math.ExpectedNet
            valid        = $math.IsValid
            reason       = $math.Reason
        })
    }

    # 3. Chunked Archival Pipeline for 162,159+ legacy activity_logs -> audit_events via psql \copy
    $activityCsv = Join-Path $ExportDir 'activity_logs.csv'
    $auditSummary = Invoke-AuditEventsChunkedArchive `
        -ActivityLogsCsvPath $activityCsv `
        -ChunkSize $AuditChunkSize `
        -IsDryRun $EffectiveDryRun `
        -PsqlBaseArgs $psqlBaseArgs
}

$completedAtUtc = (Get-Date).ToUniversalTime().ToString('o')

$report = [ordered]@{
    schema_version    = '1.0'
    mode              = $modeLabel
    self_test         = $selfTestMode
    started_at_utc    = $startedAtUtc
    completed_at_utc  = $completedAtUtc
    export_dir        = if ($ExportDir) { $ExportDir } else { $null }
    products          = [ordered]@{
        total          = $productResults.Count
        valid_upic     = @($productResults | Where-Object { $_.upic_valid }).Count
        invalid_upic   = @($productResults | Where-Object { -not $_.upic_valid }).Count
        html_sanitized = @($productResults | Where-Object { $_.html_stripped }).Count
        samples        = if ($selfTestMode) { $productResults } else { @($productResults | Select-Object -First 10) }
    }
    batch_containers  = [ordered]@{
        total           = $containerResults.Count
        valid_weight    = @($containerResults | Where-Object { $_.valid }).Count
        invalid_weight  = @($containerResults | Where-Object { -not $_.valid }).Count
        samples         = if ($selfTestMode) { $containerResults } else { @($containerResults | Select-Object -First 10) }
    }
    audit_events_archive = $auditSummary
    anomalies_count      = $anomalies.Count
    anomalies            = $anomalies
}

$reportDir = Split-Path -Path $ReportPath -Parent
if (-not [string]::IsNullOrWhiteSpace($reportDir) -and -not (Test-Path -LiteralPath $reportDir)) {
    New-Item -ItemType Directory -Path $reportDir -Force | Out-Null
}

$report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $ReportPath -Encoding UTF8

Write-Host "Products checked    : $($report.products.total) (HTML stripped: $($report.products.html_sanitized), Invalid UPIC: $($report.products.invalid_upic))"
Write-Host "Containers checked  : $($report.batch_containers.total) (Weight mismatches: $($report.batch_containers.invalid_weight))"
Write-Host "Audit archive rows  : $($auditSummary.total_rows) across $($auditSummary.chunks_processed) chunk(s) of $AuditChunkSize"
Write-Host "Reconciliation file : $ReportPath" -ForegroundColor Green
