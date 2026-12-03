[CmdletBinding()]
param(
    [string]$OutputPath = '',
    [string]$InputPath = '',
    [string]$Browser = 'firefox',
    [string]$YtDlp = (Join-Path $PSScriptRoot 'yt-dlp.exe'),
    [string[]]$Classify = @(),
    [switch]$Preview
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$catalogPath = Join-Path $repo 'data/shorts-data.js'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$initialHash = (Get-FileHash -LiteralPath $catalogPath).Hash
$source = Get-Content -LiteralPath $catalogPath -Raw -Encoding UTF8

# Catalog rows are JSON objects, one per line (also supported by Export-TopShorts).
$items = @(foreach ($line in ($source -split '\r?\n')) {
    $row = $line.Trim().TrimEnd(',')
    if ($row -match '^\{"id"\s*:') { $row | ConvertFrom-Json }
})
if (-not $items.Count -or $source -match 'shortsCatalog\.items\.unshift\(') {
    throw 'Unexpected catalog format. No site data changed.'
}
$chronologyMatch = [regex]::Match($source, '(?s)shortsCatalog\.chronology\s*=\s*(\[.*?\])\s*;')
if (-not $chronologyMatch.Success) { throw 'Catalog chronology is missing.' }
$oldOrder = @(foreach ($id in (ConvertFrom-Json -InputObject $chronologyMatch.Groups[1].Value)) {
    if ($id -is [string] -and $id -cmatch '^[A-Za-z0-9_-]{11}$') { $id }
})
$pendingMatch = [regex]::Match($source, '(?s)shortsCatalog\.pending\s*=\s*(\[.*?\])\s*;')
$oldPending = @(if ($pendingMatch.Success) {
    foreach ($id in (ConvertFrom-Json -InputObject $pendingMatch.Groups[1].Value)) {
        if ($id -is [string] -and $id -cmatch '^[A-Za-z0-9_-]{11}$') { $id }
    }
})
$known = [System.Collections.Generic.Dictionary[string,object]]::new([StringComparer]::Ordinal)
foreach ($item in $items) {
    if ($known.ContainsKey($item.id)) { throw "Duplicate catalog ID: $($item.id)" }
    $known[$item.id] = $item
}
$decisions = [System.Collections.Generic.Dictionary[string,object]]::new([StringComparer]::Ordinal)
foreach ($decision in $Classify) {
    $parts = $decision -split ':', 3
    if ($parts.Count -lt 2 -or $parts[0] -cnotmatch '^[A-Za-z0-9_-]{11}$' -or $parts[1] -notin @('translation','cover','original','personal','exclude') -or ($parts[1] -eq 'original' -and ($parts.Count -ne 3 -or -not $parts[2].Trim()))) {
        throw "Invalid classification: $decision. Use ID:translation, ID:cover, ID:original:Song, ID:personal, or ID:exclude."
    }
    if ($known.ContainsKey($parts[0])) { throw "Already classified in the catalog: $($parts[0])" }
    $decisions[$parts[0]] = $parts
}

if (-not $InputPath) {

if (-not $OutputPath) {
    $downloads = if (Test-Path -LiteralPath 'D:\Downloads' -PathType Container) {
        'D:\Downloads'
    } else {
        Join-Path $env:USERPROFILE 'Downloads'
    }
    $OutputPath = Join-Path $downloads ('shorts-all-{0}.json' -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
}

$OutputPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputPath)
if (Test-Path -LiteralPath $OutputPath) {
    throw "Output file already exists: $OutputPath"
}

$command = Get-Command $YtDlp -ErrorAction Stop
$url = 'https://www.youtube.com/@nikamoiseeva/shorts'
$ytArgs = @('--flat-playlist', '--dump-single-json')
if ($Browser) { $ytArgs += @('--cookies-from-browser', $Browser) }
$ytArgs += $url

Write-Host "Exporting Shorts from $url"
$json = (& $command.Source @ytArgs) -join "`n"
if ($LASTEXITCODE -ne 0 -or -not $json) {
    throw "yt-dlp export failed (exit code: $LASTEXITCODE)."
}

$export = $json | ConvertFrom-Json
if (-not $export.entries -or $export.entries.Count -eq 0) { throw 'No Shorts were returned.' }

$directory = Split-Path -Parent $OutputPath
if (-not (Test-Path -LiteralPath $directory -PathType Container)) {
    $null = New-Item -ItemType Directory -Path $directory -Force
}

# Store UTF-8 without BOM, compatible with JSON parsers.
[System.IO.File]::WriteAllText($OutputPath, $json, $utf8)
Write-Host "Exported $($export.entries.Count) Shorts: $OutputPath"
$InputPath = $OutputPath
} else {
    $InputPath = (Resolve-Path -LiteralPath $InputPath).Path
    $export = Get-Content -LiteralPath $InputPath -Raw -Encoding UTF8 | ConvertFrom-Json
}

if ($export.channel_id -ne 'UCaNHjv1EbDNg0jyWDuH5Thw' -or -not $export.entries.Count) { throw 'Invalid channel export.' }
$feed = @($export.entries | Where-Object { $_.id -cmatch '^[A-Za-z0-9_-]{11}$' })
$feedById = [System.Collections.Generic.Dictionary[string,object]]::new([StringComparer]::Ordinal)
foreach ($entry in $feed) { $feedById[$entry.id] = $entry }
$missing = @($items | Where-Object { -not $feedById.ContainsKey($_.id) })
if ($missing.Count -gt [Math]::Max(5, $items.Count * 0.1)) { throw 'Export appears incomplete; no site data changed.' }
foreach ($id in $decisions.Keys) { if (-not $feedById.ContainsKey($id)) { throw "Classification ID not in export: $id" } }

# The release snippet is explicitly linked to its song in the site configuration.
$configText = Get-Content -LiteralPath (Join-Path $repo 'site-config.js') -Raw -Encoding UTF8
$configMatch = [regex]::Match($configText, '(?s)window\.NikaSiteConfig\s*=\s*(\{.*?\})\s*;')
$release = if ($configMatch.Success) { ($configMatch.Groups[1].Value | ConvertFrom-Json).release }
$releaseIds = @(foreach ($snippet in $release.snippets.PSObject.Properties) {
    if ($snippet.Value -match '^https://(?:www\.)?youtube\.com/shorts/([A-Za-z0-9_-]{11})(?:[/?#]|$)') { $Matches[1] }
})
$updated = 0
$added = 0
$pending = @()
$unavailableViews = 0
foreach ($entry in $feed) {
    $id = [string]$entry.id
    $viewCount = 0L
    $hasViews = [long]::TryParse([string]$entry.view_count, [ref]$viewCount) -and $viewCount -ge 0
    if ($known.ContainsKey($id)) {
        if ($hasViews) {
            if ($known[$id].views -ne $viewCount) { $updated++ }
            $known[$id].views = $viewCount
        } else { $unavailableViews++ }
        continue
    }
    # An ID already in the old chronology but not in the catalog was excluded.
    # Previously unclassified new items remain pending until resolved.
    $type = ''
    $song = ''
    if ($decisions.ContainsKey($id)) {
        $type = $decisions[$id][1]
        if ($decisions[$id].Count -eq 3) { $song = $decisions[$id][2] }
    } elseif ($id -cin $releaseIds) { $type = 'original'; $song = $release.title }
    elseif ($id -cin $oldOrder -and $id -cnotin $oldPending) { continue }
    elseif ($entry.title -match '(?i)#(?:translation|\u043f\u0435\u0440\u0435\u0432\u043e\u0434\u043f\u0435\u0441\u043d\u0438)\b') { $type = 'translation' }
    elseif ($entry.title -match '(?i)#(?:cover|\u043a\u0430\u0432\u0435\u0440)\b') { $type = 'cover' }
    if ($type -eq 'exclude') { continue }
    if (-not $type) {
        $pending += $id
        Write-Warning "Needs classification: $id - $($entry.title)"
        continue
    }
    $title = ([string]$entry.title -replace '\s+#.*$', '').Trim()
    $thumbnail = $entry.thumbnails | Where-Object { $_.url -and $_.height -gt $_.width } | Sort-Object height -Descending | Select-Object -First 1
    $row = [ordered]@{id=$id; title=$title; type=$type}
    if ($song) { $row.song = $song }
    $row.views = if ($hasViews) { $viewCount } else { $null }
    $row.thumbnail = if ($thumbnail) { $thumbnail.url } else { "https://i.ytimg.com/vi/$id/hqdefault.jpg" }
    $row.search = [string]$entry.title
    $known[$id] = [pscustomobject]$row
    $added++
}

$order = @(@($feed | ForEach-Object { [string]$_.id }) + @($oldOrder) + @($items | ForEach-Object { [string]$_.id }) | Select-Object -Unique)
$pending = @($pending + @($oldPending | Where-Object { -not $feedById.ContainsKey($_) }) | Select-Object -Unique)
$previousIds = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
foreach ($item in $items) { [void]$previousIds.Add($item.id) }
$newItems = @(@(foreach ($id in $order) { if ($known.ContainsKey($id) -and -not $previousIds.Contains($id)) { $known[$id] } }) + $items)
$date = (Get-Item -LiteralPath $InputPath).LastWriteTimeUtc
try { $zone = [TimeZoneInfo]::FindSystemTimeZoneById('Russian Standard Time') }
catch { $zone = [TimeZoneInfo]::FindSystemTimeZoneById('Europe/Moscow') }
$date = [TimeZoneInfo]::ConvertTimeFromUtc($date, $zone)
$dateText = $date.ToString("d MMMM yyyy 'g.'", [Globalization.CultureInfo]::GetCultureInfo('ru-RU')).Replace('g.', [string][char]0x0433 + '.')
$lines = @('// Public view counts are snapshots from the channel export.', 'const shortsCatalog = {', ('  updated: ' + (ConvertTo-Json -InputObject $dateText -Compress) + ','), '  items: [')
$rows = @(foreach ($item in $newItems) { '    ' + (ConvertTo-Json -InputObject $item -Depth 10 -Compress) })
$lines += ($rows -join ",`n")
$lines += @('  ]', '};', '', '// Channel feed order includes intentionally excluded and unclassified IDs.', 'shortsCatalog.chronology = [')
for ($offset = 0; $offset -lt $order.Count; $offset += 8) {
    $last = [Math]::Min($offset + 7, $order.Count - 1)
    $chunk = (ConvertTo-Json -InputObject @($order[$offset..$last]) -Compress).Trim('[',']')
    $lines += ('  ' + $chunk + $(if ($last -lt $order.Count - 1) { ',' }))
}
$lines += @('];', ('shortsCatalog.pending = ' + (ConvertTo-Json -InputObject @($pending) -Compress) + ';'))
Write-Host "Catalog: $($newItems.Count) | Views updated: $updated | Added: $added | Pending: $($pending.Count) | Unavailable: $($missing.Count) | Missing counts: $unavailableViews"
if ($Preview) { Write-Host 'Preview only; catalog not changed.'; return }
if ((Get-FileHash -LiteralPath $catalogPath).Hash -ne $initialHash) { throw 'Catalog changed during export. Run again with -InputPath.' }
[IO.File]::WriteAllText($catalogPath, ($lines -join "`n") + "`n", $utf8)
Write-Host "Updated: $catalogPath ($dateText)"
