#requires -Version 5.1
<#
.SYNOPSIS
  Build the Clubnika performances index from the offline stream-comment archive.
.EXAMPLE
  .\Tools\Update-Performances.ps1 -Preview
.EXAMPLE
  .\Tools\Update-Performances.ps1
.NOTES
  Put in Clubnika\Tools. Reads the catalogue from songs.html (catalog-data).
  It never accesses YouTube or changes the original comment archive.
  A matching pair of artist and title generates a stable songId if the catalogue
  does not already contain IDs. Ambiguous/no matches are kept for manual review.
  Optional data/performance-aliases.json: [{"song":"source title","artist":"source artist","songId":"catalogue ID"}]
#>
[CmdletBinding()]
param(
    [string]$ArchiveRoot = 'D:\ClubnikaData\streams',
    [string]$RepositoryRoot = (Split-Path -Parent $PSScriptRoot),
    [string]$CatalogPath = '',
    [string]$OutputPath = '',
    [string]$ReportPath = '',
    [string]$AliasesPath = '',
    [switch]$Preview,
    [switch]$AllowPrune
)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$repo = [IO.Path]::GetFullPath($RepositoryRoot)
$archive = [IO.Path]::GetFullPath($ArchiveRoot)
if (-not $CatalogPath) { $CatalogPath = Join-Path $repo 'songs.html' }
if (-not $OutputPath) { $OutputPath = Join-Path $repo 'data\performances.json' }
if (-not $ReportPath) { $ReportPath = Join-Path $archive 'reports\performances-review.json' }
if (-not $AliasesPath) { $AliasesPath = Join-Path $repo 'data\performance-aliases.json' }
$OutputPath = [IO.Path]::GetFullPath($OutputPath)
$ReportPath = [IO.Path]::GetFullPath($ReportPath)

function Read-Json([string]$Path) { Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | ConvertFrom-Json }
function Save-Json([string]$Path, $Value) {
    [void](New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($Path)) -Force)
    $tmp = "$Path.$([Guid]::NewGuid().ToString('N')).tmp"
    [IO.File]::WriteAllText($tmp, (ConvertTo-Json -InputObject $Value -Depth 30), $utf8)
    if ([IO.File]::Exists($Path)) { [IO.File]::Replace($tmp,$Path,[NullString]::Value) }
    else { [IO.File]::Move($tmp,$Path) }
}
function Normalize-Name([string]$Value) {
    if (-not $Value) { return '' }
    $s = $Value.Normalize([Text.NormalizationForm]::FormKC).ToLowerInvariant().Replace('ё','е')
    return ([regex]::Replace($s,'[^\p{L}\p{N}]+',' ').Trim())
}
function Pair-Key([string]$Artist,[string]$Title) { return (Normalize-Name $Artist) + '|' + (Normalize-Name $Title) }
function Clean-Artist([string]$Artist) {
    $value = $Artist -replace '(?i)\s*\.\s*(?:из\s+(?:к/ф|фильма|м/ф)|слова|стихи|музыка|композитор|автор)\b.*$',''
    $value = $value -replace '(?i)\s*\((?:авторская|авторская песня|cover|кавер|на русском|ак[ао]пелла)\).*$', ''
    $value = $value -replace '(?i)\s+[-–—]\s+(?:ак[ао]пелла|на русском|кавер)\s*$', ''
    return $value.Trim().TrimEnd('.')
}
function Title-Keys([string]$Title) {
    $options = @($Title, ($Title -replace '\s*\([^()]*\)\s*',' '))
    foreach ($m in [regex]::Matches($Title,'\(([^()]+)\)')) { $options += $m.Groups[1].Value }
    return @($options | ForEach-Object { Normalize-Name $_ } | Where-Object { $_ } | Select-Object -Unique)
}
function Artist-Keys([string]$Artist) {
    $clean = Clean-Artist $Artist
    $withoutPrefix = $clean -replace '^(?i)(?:виа|группа|гр\.)\s+',''
    $options = @($Artist,$clean,$withoutPrefix)
    # The Clubnika catalogue often abbreviates first names (А. Варум) while
    # pinned comments spell them out (Анжелика Варум). Keep title matching strict.
    foreach ($part in ($withoutPrefix -split '\s*,\s*')) {
        $name = Normalize-Name $part
        if (-not $name) { continue }
        $options += $name
        $initial = [regex]::Match($name,'^(?<first>[а-я])\p{L}*\s+(?<last>[а-я]\p{L}*)$')
        if ($initial.Success) { $options += $initial.Groups['first'].Value + ' ' + $initial.Groups['last'].Value }
    }
    return @($options | ForEach-Object { Normalize-Name $_ } | Where-Object { $_ } | Select-Object -Unique)
}
function Add-Index($Index,[string]$Key,$Item) {
    if (-not $Index.ContainsKey($Key)) { $Index[$Key] = New-Object 'System.Collections.Generic.List[object]' }
    foreach ($existing in $Index[$Key]) { if ($existing.id -eq $Item.id) { return } }
    $Index[$Key].Add($Item)
}
function New-Song([string]$Artist,[string]$Title,$Id,$Original) {
    $artist = $Artist.Trim(); $title = $Title.Trim()
    if (-not $artist -or -not $title) { return }
    if ($null -eq $Id -or [string]$Id -eq '') { $Id = Pair-Key $artist $title }
    return [pscustomobject]@{id=$Id; artist=$artist; title=$title; isOriginal=([bool]($Original -eq $true -or (Normalize-Name (Clean-Artist $artist)) -eq 'ника моисеева'))}
}

if (-not (Test-Path -LiteralPath $CatalogPath -PathType Leaf)) { throw "Catalogue not found: $CatalogPath. Use -CatalogPath to specify songs.html or a JSON catalogue." }
$catalog = @()
if ([IO.Path]::GetExtension($CatalogPath) -ieq '.html') {
    $html = Get-Content -LiteralPath $CatalogPath -Raw -Encoding UTF8
    $m = [regex]::Match($html,'(?is)<script\b[^>]*\bid\s*=\s*["'']catalog-data["''][^>]*>(.*?)</script>')
    if (-not $m.Success) { throw 'The catalogue-data block was not found in songs.html. Supply the current catalogue with -CatalogPath.' }
    $catalog = @(foreach ($line in ($m.Groups[1].Value -split '\r?\n')) {
        $parts = $line.Trim().Split('|')
        if ($parts.Count -lt 2) { continue }
        for ($i=1; $i -lt $parts.Count; $i++) { New-Song $parts[0] $parts[$i] $null $false }
    })
} else {
    $json = Read-Json $CatalogPath
    if ($json.PSObject.Properties['songs']) { $json = $json.songs }
    elseif ($json.PSObject.Properties['items']) { $json = $json.items }
    $catalog = @(foreach ($song in $json) {
        $name = if ($song.title) { $song.title } else { $song.song }
        New-Song $song.artist $name $song.id $song.isOriginal
    })
}
if ($catalog.Count -eq 0) { throw 'The catalogue contains no artist/title records.' }

$direct = @{}; $variants = @{}; $byTitle = @{}; $byId = @{}
foreach ($item in $catalog) {
    $key = [string]$item.id
    if ($byId.ContainsKey($key)) {
        if ((Pair-Key $byId[$key].artist $byId[$key].title) -ne (Pair-Key $item.artist $item.title)) { throw "Duplicate catalogue ID: $key" }
        continue
    }
    $byId[$key] = $item
    Add-Index $direct (Pair-Key $item.artist $item.title) $item
    foreach ($tk in (Title-Keys $item.title)) {
        Add-Index $byTitle $tk $item
        foreach ($ak in (Artist-Keys $item.artist)) { Add-Index $variants "$ak|$tk" $item }
    }
}
$aliases = @{}
if (Test-Path -LiteralPath $AliasesPath -PathType Leaf) {
    foreach ($alias in (Read-Json $AliasesPath)) {
        if (-not $alias.song -or -not $alias.artist -or -not $byId.ContainsKey([string]$alias.songId)) { throw 'Invalid entry in performance-aliases.json.' }
        $key = Pair-Key $alias.artist $alias.song
        if ($aliases.ContainsKey($key) -and $aliases[$key] -ne [string]$alias.songId) { throw "Conflicting alias: $key" }
        $aliases[$key] = [string]$alias.songId
    }
}

function Find-Song([string]$Artist,[string]$Title) {
    $key = Pair-Key $Artist $Title
    if ($aliases.ContainsKey($key)) { return [pscustomobject]@{song=$byId[$aliases[$key]];status='alias';candidates=@()} }
    if ($direct.ContainsKey($key)) {
        if ($direct[$key].Count -eq 1) { return [pscustomobject]@{song=$direct[$key][0];status='exact';candidates=@()} }
        return [pscustomobject]@{song=$null;status='ambiguous';candidates=@($direct[$key] | ForEach-Object { $_ })}
    }
    $hits = @{}; $suggestions = @{}
    foreach ($tk in (Title-Keys $Title)) {
        if ($byTitle.ContainsKey($tk)) { foreach ($item in $byTitle[$tk]) { $suggestions[[string]$item.id] = $item } }
        foreach ($ak in (Artist-Keys $Artist)) {
            $pair = "$ak|$tk"
            if ($variants.ContainsKey($pair)) { foreach ($item in $variants[$pair]) { $hits[[string]$item.id] = $item } }
        }
    }
    if ($hits.Count -eq 1) { return [pscustomobject]@{song=@($hits.Values)[0];status='normalized';candidates=@()} }
    if ($hits.Count -gt 1) { return [pscustomobject]@{song=$null;status='ambiguous';candidates=@($hits.Values)} }
    return [pscustomobject]@{song=$null;status='unmatched';candidates=@($suggestions.Values)}
}

function Time-Seconds([string]$Time) {
    $parts = @($Time.Split(':') | ForEach-Object { [int]$_ })
    if ($parts.Count -eq 2 -and $parts[1] -lt 60) { return $parts[0]*60+$parts[1] }
    if ($parts.Count -eq 3 -and $parts[1] -lt 60 -and $parts[2] -lt 60) { return $parts[0]*3600+$parts[1]*60+$parts[2] }
    return -1
}
function Stream-Date($Record) {
    foreach ($value in @($Record.releaseTimestamp,$Record.timestamp)) {
        if ($null -ne $value -and [long]$value -gt 0) { return [DateTimeOffset]::FromUnixTimeSeconds([long]$value).UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'") }
    }
    return [string]$Record.date
}

$commentsDir = Join-Path $archive 'comments'
if (-not (Test-Path -LiteralPath $commentsDir -PathType Container)) { throw "Archive not found: $commentsDir" }
$files = @(Get-ChildItem -LiteralPath $commentsDir -Filter '*.json' -File | Sort-Object Name)
if ($files.Count -eq 0) { throw 'No stream records found.' }
$streams = New-Object 'System.Collections.Generic.List[object]'
$issues = New-Object 'System.Collections.Generic.List[object]'
$review = @{}
$coverCopies = New-Object 'System.Collections.Generic.List[object]'
$count = 0; $matched = 0; $originals = 0
$linePattern = '^\s*(?:[•*]\s*)?(?<time>\d{1,3}:\d{2}(?::\d{2})?)\s*[-–—]\s*(?<body>.+?)\s*$'
$secondPattern = '^(?<time>\d{1,3}:\d{2}(?::\d{2})?)\s*[-–—]\s*(?<body>.+)$'

foreach ($file in $files) {
    try { $record = Read-Json $file.FullName } catch { $issues.Add([ordered]@{file=$file.Name;type='invalid_json'}); continue }
    $id = [string]$record.id
    if ($id -notmatch '^[A-Za-z0-9_-]{11}$' -or $record.complete -ne $true -or $file.BaseName -cne $id) { $issues.Add([ordered]@{file=$file.Name;type='invalid_or_incomplete_record'}); continue }
    $pin = $null
    if ($record.PSObject.Properties['pinnedStatus']) {
        if ($record.pinnedStatus -eq 'found') { $pin = $record.pinnedComment }
    } else {
        # Older full-comment exports do not contain pinnedStatus/pinnedComment.
        $pin = $record.comments | Where-Object { $_.is_pinned -eq $true } | Select-Object -First 1
    }
    if (-not $pin -or -not $pin.text) { $issues.Add([ordered]@{videoId=$id;date=$record.date;type='no_pinned_comment';status=$record.pinnedStatus}); continue }
    $performances = New-Object 'System.Collections.Generic.List[object]'
    $seen = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($line in ($pin.text -split '\r?\n')) {
        $m = [regex]::Match($line,$linePattern)
        if (-not $m.Success) {
            if ($line -match '^\s*\d{1,3}:\d{2}') { $issues.Add([ordered]@{videoId=$id;type='unparsed_timestamp_line';line=$line}) }
            continue
        }
        $time = $m.Groups['time'].Value; $body = $m.Groups['body'].Value.Trim()
        $seconds = Time-Seconds $time
        $second = [regex]::Match($body,$secondPattern)
        $extraTime = $null; $extraSeconds = $null
        if ($second.Success) {
            $extraTime = $second.Groups['time'].Value; $extraSeconds = Time-Seconds $extraTime
            $body = $second.Groups['body'].Value.Trim()
            $issues.Add([ordered]@{videoId=$id;type='multiple_timestamps';time=$time;additionalTime=$extraTime;line=$line})
        }
        if ($seconds -lt 0 -or ($record.duration -gt 0 -and $seconds -ge $record.duration)) {
            $issues.Add([ordered]@{videoId=$id;type='invalid_timestamp';line=$line}); continue
        }
        $sep = [regex]::Match($body,'\s+[-–—]\s+')
        if (-not $sep.Success) {
            if ((Normalize-Name $body) -notin @('начало','конец','перерыв','антракт','розыгрыш','пауза','чат','общение','финал')) {
                $issues.Add([ordered]@{videoId=$id;type='missing_artist';line=$line})
            }
            continue
        }
        # Split only at the first title/artist separator; additional dashes can be in artist notes.
        $sourceSong = $body.Substring(0,$sep.Index).Trim()
        $sourceArtist = $body.Substring($sep.Index+$sep.Length).Trim()
        if (-not $sourceSong -or -not $sourceArtist) { $issues.Add([ordered]@{videoId=$id;type='empty_song_or_artist';line=$line}); continue }
        $dedupeKey = "$seconds|$(Pair-Key $sourceArtist $sourceSong)"
        if (-not $seen.Add($dedupeKey)) { continue }
        $match = Find-Song $sourceArtist $sourceSong
        $isOriginal = ((Normalize-Name (Clean-Artist $sourceArtist)) -eq 'ника моисеева' -or $sourceArtist -match '(?i)\bавторская\b')
        $songId = $null; $songName = $sourceSong; $artistName = $sourceArtist
        if ($match.song) {
            $songId = $match.song.id; $songName = $match.song.title; $artistName = $match.song.artist
            $isOriginal = $isOriginal -or $match.song.isOriginal
            $matched++
        } else {
            $k = Pair-Key $sourceArtist $sourceSong
            if (-not $review.ContainsKey($k)) {
                $review[$k] = [ordered]@{song=$sourceSong;artist=$sourceArtist;status=$match.status;count=0;occurrences=(New-Object 'System.Collections.Generic.List[object]');candidates=@($match.candidates | Sort-Object artist,title | ForEach-Object { [ordered]@{songId=$_.id;song=$_.title;artist=$_.artist} })}
            }
            $review[$k]['count']++
            $review[$k]['occurrences'].Add([ordered]@{videoId=$id;date=$record.date;time=$time;seconds=$seconds})
        }
        $entry = [ordered]@{song=$songName;artist=$artistName;time=$time;seconds=$seconds;url="https://www.youtube.com/watch?v=$id&t=${seconds}s";songId=$songId;isOriginal=[bool]$isOriginal}
        if ($songName -cne $sourceSong -or $artistName -cne $sourceArtist) { $entry.sourceSong=$sourceSong; $entry.sourceArtist=$sourceArtist }
        if ($null -ne $extraTime) { $entry.additionalTime=$extraTime; $entry.additionalSeconds=$extraSeconds }
        $performances.Add($entry); $count++
        if ($isOriginal) { $originals++ }
    }
    if ($performances.Count -eq 0) { $issues.Add([ordered]@{videoId=$id;type='no_song_lines'}); continue }
    $cover = $null
    if ($record.cover -match ('^covers/' + [regex]::Escape($id) + '\.(?:jpg|jpeg|png|webp|avif)$')) {
        $sourceCover = Join-Path $archive ($record.cover -replace '/', [string][IO.Path]::DirectorySeparatorChar)
        if ((Test-Path -LiteralPath $sourceCover -PathType Leaf) -and (Get-Item -LiteralPath $sourceCover).Length -gt 0) {
            $name = [IO.Path]::GetFileName($sourceCover)
            $cover = "data/stream-covers/$name"
            $coverCopies.Add([ordered]@{source=$sourceCover;destination=(Join-Path $repo "data\stream-covers\$name")})
        }
    }
    if (-not $cover) {
        $issues.Add([ordered]@{videoId=$id;type='cover_missing'})
        if ($record.thumbnailUrl -match '^https://(?:i\.ytimg\.com|img\.youtube\.com)/') { $cover = $record.thumbnailUrl }
    }
    $streams.Add([ordered]@{videoId=$id;title=$record.title;date=(Stream-Date $record);cover=$cover;duration=$record.duration;performances=@($performances | Sort-Object { $_.seconds })})
}

$result = @($streams | Sort-Object { $_.date } -Descending)
$report = [ordered]@{generatedAt=[DateTime]::UtcNow.ToString('o');archiveFiles=$files.Count;streams=$result.Count;performances=$count;matched=$matched;unmatched=($count-$matched);originalPerformances=$originals;unmatchedSongs=@($review.Values | Sort-Object -Property @{Expression={$_['count']};Descending=$true},@{Expression={$_['song']}});issues=@($issues | ForEach-Object { $_ })}
Write-Host "Catalogue: $($byId.Count) | Archive files: $($files.Count) | Streams with songs: $($result.Count)"
Write-Host "Performances: $count | Matched: $matched | Unmatched: $($count-$matched) | Original: $originals"
Write-Host "Unmatched groups: $($review.Count) | Issues: $($issues.Count) | Local covers: $($coverCopies.Count)"
if ($Preview) { Write-Host 'Preview only; no files changed.'; return }
if ($result.Count -eq 0) { throw 'No performances found; existing site data was not replaced.' }

if ((Test-Path -LiteralPath $OutputPath -PathType Leaf) -and -not $AllowPrune) {
    # Windows PowerShell can return a JSON array as one pipeline object.
    # Flatten previous indexes (including a nested array from an earlier run).
    function Get-FlatStreamRecords($Value) {
        foreach ($item in $Value) {
            if ($item -is [System.Array]) { Get-FlatStreamRecords $item }
            elseif ($null -ne $item -and $item.videoId -is [string] -and $item.videoId -match '^[A-Za-z0-9_-]{11}$') { $item }
        }
    }
    $old = @(Get-FlatStreamRecords (Read-Json $OutputPath))
    $newIds = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($stream in $result) { [void]$newIds.Add([string]$stream.videoId) }
    $missing = @(foreach ($stream in $old) {
        if ($newIds.Add([string]$stream.videoId)) { $stream }
    })
    if ($missing.Count -gt 0) {
        # Preserve the last successful version of streams temporarily absent from the new scan.
        Write-Warning "$($missing.Count) previous stream(s) skipped in the current scan; keeping their existing performances."
        foreach ($stream in $missing) { Write-Warning "Retained: $($stream.videoId) - $($stream.title)" }
        $result = @(($result + $missing) | Sort-Object { $_.date } -Descending)
        $report['retainedStreams'] = @($missing | Select-Object videoId,title,date)
    }
}
$report['publishedStreams'] = $result.Count
$report['publishedPerformances'] = ($result | ForEach-Object { $_.performances.Count } | Measure-Object -Sum).Sum
foreach ($copy in $coverCopies) {
    [void](New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($copy.destination)) -Force)
    if (-not (Test-Path -LiteralPath $copy.destination -PathType Leaf) -or (Get-Item -LiteralPath $copy.destination).Length -ne (Get-Item -LiteralPath $copy.source).Length -or (Get-Item -LiteralPath $copy.destination).LastWriteTimeUtc -lt (Get-Item -LiteralPath $copy.source).LastWriteTimeUtc) {
        Copy-Item -LiteralPath $copy.source -Destination $copy.destination -Force
    }
}
Save-Json $ReportPath $report
Save-Json $OutputPath $result
Write-Host "Site data: $OutputPath"
Write-Host "Review report: $ReportPath"
