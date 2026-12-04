#requires -Version 7.0

param(
    [string]$Root = "D:\ClubnikaData\Performances",
    [string]$VideoId,
    [switch]$Preview,
    [switch]$ExportCatalog
)

$ErrorActionPreference = "Stop"

$boundaries = Get-Content "$PSScriptRoot\audio-boundaries.json" -Raw |
    ConvertFrom-Json -AsHashtable

$streams = Get-Content "$PSScriptRoot\..\data\performances.json" -Raw -Encoding UTF8 |
    ConvertFrom-Json

$output = Join-Path $Root "Songs"
$index = @{}
$stable = @{}
$slots = @{}
$previous = @{}
$linkedPath = Join-Path $output 'telegram-audio-linked.json'
if (Test-Path -LiteralPath $linkedPath) {
    foreach ($track in (Get-Content -LiteralPath $linkedPath -Raw -Encoding UTF8 | ConvertFrom-Json -AsHashtable).tracks) {
        if ($track.videoId -and $null -ne $track.startSeconds) {
            $previous[$track.path.Replace('\','/')] = $track
        }
    }
}
if ($VideoId -and $ExportCatalog) { throw 'ExportCatalog must include all streams.' }
if ($VideoId -and !@($streams | Where-Object videoId -eq $VideoId).Count) { throw 'Unknown video ID.' }
$dateCounts = @{}
foreach ($s in $streams) {
    $d = ([datetime]$s.date).ToString('yyyy-MM-dd')
    $dateCounts[$d]++
}

foreach ($stream in $streams) {

    $id = $stream.videoId
    if ($VideoId -and $id -ne $VideoId) { continue }
    if (!$boundaries.ContainsKey($id)) { continue }

    $date = ([datetime]$stream.date).ToString("yyyy-MM-dd")
    $songs = @($stream.performances | Sort-Object seconds)
    $ends = $boundaries[$id]

    if ($songs.Count -ne $ends.Count) {
        Write-Warning "Song count mismatch: $date"
        continue
    }

    $audio = @(Get-ChildItem $Root -File |
        Where-Object {
            $_.BaseName.EndsWith("_$id") -and
            $_.Extension -in ".webm", ".m4a", ".opus", ".mp3"
        })

    $folder = Join-Path $output $date
    $existing = @(Get-ChildItem -LiteralPath $folder -File -Filter '*.mp3' -ErrorAction SilentlyContinue | Where-Object Name -notlike '*.partial.mp3')

    for ($i = 0; $i -lt $songs.Count; $i++) {

        $song = $songs[$i]
        $start = [int]$song.seconds
        $end = [int]$ends[$i]
        $duration = $end - $start

        $upper = if ($i + 1 -lt $songs.Count) {
            $songs[$i + 1].seconds
        } else {
            $stream.duration
        }

        if ($duration -le 0 -or $end -gt $upper) {
            Write-Warning "Invalid timing: $date $($song.song)"
            continue
        }

        $name = ("{0:D2} - {1} - {2}" -f
            ($i+1), $song.artist, $song.song) -replace '[<>:"/\\|?*]', '_'

        $target = Join-Path $folder "$name.mp3"
        $relative = "$date/$name.mp3"

        $index[$relative] = @{
            videoId = $id
            startSeconds = $start
            endSeconds = $end
            youtubeUrl = "https://www.youtube.com/watch?v=$id&t=${start}s"
        }
        $slot = "$date/{0:D2}" -f ($i+1)
        $stable["${id}:$start"] = $index[$relative]
        if ($dateCounts[$date] -eq 1) { $slots[$slot] = $index[$relative] }

        if ($ExportCatalog) { continue }
        $prefix = '{0:D2} - ' -f ($i+1)
        $matches = @($existing | Where-Object {
            $path = "$date/$($_.Name)"
            if ($previous.ContainsKey($path)) {
                $previous[$path].videoId -eq $id -and $previous[$path].startSeconds -eq $start
            } else {
                $dateCounts[$date] -eq 1 -and $_.Name.StartsWith($prefix)
            }
        })
        if ($matches.Count) {
            Write-Host "Skip existing performance: $date $name" -ForegroundColor DarkGray
            continue
        }

        if (Test-Path -LiteralPath $target) {
            Write-Host "Skip: $name" -ForegroundColor DarkGray
            continue
        }

        if ($Preview) {
            Write-Host "$date $name : $start - $end"
            continue
        }

        if ($audio.Count -ne 1) {
            Write-Warning "Audio missing or ambiguous: $date"
            continue
        }

        New-Item -ItemType Directory -Force -Path $folder | Out-Null

        $tmp = "$target.$([guid]::NewGuid().ToString('N')).partial.mp3"

        ffmpeg -hide_banner -loglevel error -n `
            -ss $start -i $audio[0].FullName `
            -t $duration -vn -c:a libmp3lame -b:a 192k `
            -metadata "title=$($song.song)" `
            -metadata "artist=$($song.artist)" `
            -metadata "album=Nika $date" `
            $tmp

        if ($LASTEXITCODE -ne 0) {
            throw "FFmpeg failed: $name"
        }

        Move-Item -LiteralPath $tmp -Destination $target

        Write-Host "$date $name" -ForegroundColor Green
    }
}

if ($ExportCatalog) {

    $catalog = Get-Content "$output\telegram-audio.json" -Raw |
        ConvertFrom-Json -AsHashtable

    $matched = 0

    foreach ($track in $catalog.tracks) {

        $key = $track.path.Replace('\','/')

        $metadata = $null
        if ($previous.ContainsKey($key)) { $metadata = $previous[$key] }
        elseif ($track.videoId -and $null -ne $track.startSeconds) { $metadata = $stable["$($track.videoId):$($track.startSeconds)"] }
        elseif ($index.ContainsKey($key)) { $metadata = $index[$key] }
        elseif ($key -match '^(\d{4}-\d{2}-\d{2}/\d+) - ' -and $slots.ContainsKey($Matches[1])) { $metadata = $slots[$Matches[1]] }
        if ($metadata) {
            foreach ($field in @('videoId','startSeconds','endSeconds','youtubeUrl')) {
                $track[$field] = $metadata[$field]
            }

            $matched++
        } else {
            Write-Warning "No video match: $key"
        }
    }

    $catalog | ConvertTo-Json -Depth 10 |
        Set-Content "$output\telegram-audio-linked.json" -Encoding UTF8

    Write-Host "Linked: $matched / $($catalog.tracks.Count)"
}
