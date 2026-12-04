#requires -Version 7.0
param(
    [string]$Root = 'D:\ClubnikaData\Performances',
    [switch]$SkipExport,
    [switch]$CheckOnly,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$config = Join-Path $PSScriptRoot 'audio-worker/wrangler.toml'
$tempFolder = New-Item -ItemType Directory -Path (Join-Path ([System.IO.Path]::GetTempPath()) ('clubnika-audio-' + [guid]::NewGuid().ToString('N')))
$worker = Join-Path $tempFolder.FullName 'audio-worker.mjs'

# Generate outside the repository: Telegram file IDs must not be committed.
$exportArgs = @{ Root = $Root; NoClipboard = $true; OutputPath = $worker; SkipExport = ($SkipExport -or $CheckOnly -or $DryRun) }
& (Join-Path $PSScriptRoot 'Export-AudioWorker.ps1') @exportArgs

& node --check $worker
if ($LASTEXITCODE -ne 0) { throw 'Generated Worker failed syntax validation.' }
if ($CheckOnly) {
    Write-Host 'Syntax OK. Nothing deployed.' -ForegroundColor Green
    return
}

$deployArgs = @('wrangler', 'deploy', $worker, '--config', $config, '--keep-vars')
if ($DryRun) { $deployArgs += '--dry-run' }
& npx @deployArgs
if ($LASTEXITCODE -ne 0) { throw 'Wrangler deployment failed.' }
if (!$DryRun) { Write-Host 'Catalog: https://clubnika-audio.aicheif.workers.dev/catalog.json' -ForegroundColor Green }
