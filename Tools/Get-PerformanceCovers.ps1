[CmdletBinding()]
param(
    [string] $Archive = (Join-Path $PSScriptRoot '..\data\performances-test.json'),
    [string] $OutputDirectory = (Join-Path $env:USERPROFILE 'Downloads\Clubnika-Performance-Covers'),
    [string] $YtDlp = (Join-Path $PSScriptRoot 'yt-dlp.exe'),
    [string] $Browser = '',
    [string[]] $Choose
)

$ErrorActionPreference = 'Stop'
$streams = Get-Content -LiteralPath $Archive -Raw -Encoding UTF8 | ConvertFrom-Json
$validIds = @($streams | ForEach-Object { $_.videoId })
$coverDirectory = Join-Path $PSScriptRoot '..\img\performances'

# Example: -Choose 'zzGHFCVG1jU:2','BsQWgQmxS5w:1'
if ($Choose) {
    foreach ($choice in $Choose) {
        if ($choice -notmatch '^([A-Za-z0-9_-]{11}):([1-3])$') { throw "Invalid choice: $choice" }
        $id = $Matches[1]; $number = $Matches[2]
        if ($id -notin $validIds) { throw "Unknown stream: $id" }
        $frame = Join-Path $OutputDirectory "$id-$number.webp"
        if (!(Test-Path -LiteralPath $frame -PathType Leaf)) { throw "Frame not found: $frame" }
        $null = New-Item -ItemType Directory -Path $coverDirectory -Force
        Copy-Item -LiteralPath $frame -Destination (Join-Path $coverDirectory "$id.webp") -Force
        Write-Host "Selected $id candidate $number"
    }
    return
}

if (!(Get-Command $YtDlp -ErrorAction SilentlyContinue)) { throw 'yt-dlp not found.' }
if (!(Get-Command ffmpeg -ErrorAction SilentlyContinue)) { throw 'ffmpeg not found.' }
$null = New-Item -ItemType Directory -Path $OutputDirectory -Force
Write-Host "Streams found: $(@($streams).Count)"
$completed = 0

foreach ($stream in $streams) {
    $id = [string]$stream.videoId
    if ($id -notmatch '^[A-Za-z0-9_-]{11}$') { Write-Warning "Invalid video ID: $id"; continue }
    $songs = @($stream.performances | Where-Object { $_.seconds -ge 0 } | Sort-Object seconds)
    if ($songs.Count -lt 3) { continue }
    # Sample songs at roughly 20%, 50%, and 80% of each set, 35 seconds into the performance.
    $ratios = @(0.2, 0.5, 0.8)
    for ($i = 0; $i -lt 3; $i++) {
        $number = $i + 1
        $index = [int][Math]::Floor(($songs.Count - 1) * $ratios[$i])
        $start = [int]$songs[$index].seconds + 35
        $end = $start + 4
        $frame = Join-Path $OutputDirectory "$id-$number.webp"
        if (Test-Path -LiteralPath $frame) { $completed++; continue }
        $clipBase = Join-Path $OutputDirectory "$id-$number-clip"
        $arguments = @('--no-playlist','--no-progress','--socket-timeout','20','--retries','1','-f','bestvideo[height<=720]/best[height<=720]','--download-sections',"*$start-$end",'--force-keyframes-at-cuts','-o',"$clipBase.%(ext)s")
        if ($Browser) { $arguments += @('--cookies-from-browser',$Browser) }
        $arguments += "https://www.youtube.com/watch?v=$id"
        Write-Host "$id candidate $number ($start s): $($songs[$index].song)"
        & $YtDlp @arguments
        if ($LASTEXITCODE -ne 0) { Write-Warning 'Clip download failed.'; continue }
        $clip = Get-ChildItem -LiteralPath $OutputDirectory -File | Where-Object { $_.BaseName -eq "$id-$number-clip" -and $_.Extension -in '.mp4','.webm','.mkv' } | Select-Object -First 1
        if (!$clip) { Write-Warning 'Clip not found.'; continue }
        & ffmpeg -hide_banner -loglevel error -y -ss 1 -i $clip.FullName -frames:v 1 -vf 'scale=640:-2' -c:v libwebp -quality 82 $frame
        if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $frame)) { Write-Warning 'Frame extraction failed.'; continue }
        $completed++
    }
}

Write-Host "Frames ready: $completed"
if (!$completed) { throw 'No frames were extracted. Check the warnings above.' }
Write-Host "Candidate frames: $OutputDirectory"
Write-Host 'Pick the best numbered WebP for each video, then rerun using -Choose videoId:number.'
