#requires -Version 7.0

param(
    [string]$Root = "D:\ClubnikaData\Performances",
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

foreach ($stream in $streams) {

    $id = $stream.videoId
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

        if ($ExportCatalog) { continue }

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

        $tmp = "$target.partial.mp3"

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

        if ($index.ContainsKey($key)) {
            foreach ($field in $index[$key].Keys) {
                $track[$field] = $index[$key][$field]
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