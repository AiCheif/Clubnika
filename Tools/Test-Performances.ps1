[CmdletBinding()]
param(
    [ValidateRange(1, 50)][int] $Count = 5,
    [string] $ChannelId = 'UCaNHjv1EbDNg0jyWDuH5Thw',
    [string[]] $VideoId,
    [string] $Output = (Join-Path $PSScriptRoot '..\data\performances-test.json')
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$key = $env:YOUTUBE_API_KEY
if (!$key) { $key = [Environment]::GetEnvironmentVariable('YOUTUBE_API_KEY', 'User') }
if (!$key) { throw 'YOUTUBE_API_KEY is not configured.' }

function Get-YouTube([string] $Query) {
    Invoke-RestMethod -Uri "https://www.googleapis.com/youtube/v3/$Query" -Headers @{'X-Goog-Api-Key' = $key} -TimeoutSec 30
}

function Read-Performances([string] $Text, [string] $Id) {
    $Text = $Text -replace '\r\n?', "`n"
    # Each timestamp starts a new entry; support both MM:SS and H:MM:SS.
    $matches = [regex]::Matches($Text, '(?m)(?<![\d:])(?<time>\d{1,3}:\d{2}(?::\d{2})?)\s*[-–—]\s*(?<line>[^\r\n]*?)(?=\s+\d{1,3}:\d{2}(?::\d{2})?\s*[-–—]|$)')
    foreach ($match in $matches) {
        $stamp = $match.Groups['time'].Value
        $seconds = 0
        foreach ($part in $stamp.Split(':')) { $seconds = $seconds * 60 + [int]$part }
        $fields = $match.Groups['line'].Value.Trim() -split '\s+[-–—]\s+', 2
        if ($fields.Count -ne 2 -or !$fields[0] -or !$fields[1]) { continue }
        [pscustomobject]@{
            song = $fields[0].Trim()
            artist = $fields[1].Trim()
            time = $stamp
            seconds = $seconds
            url = "https://www.youtube.com/watch?v=$Id&t=${seconds}s"
        }
    }
}

if (!$VideoId) {
    $response = Get-YouTube "search?part=snippet&channelId=$ChannelId&eventType=completed&type=video&order=date&maxResults=$Count"
    $VideoId = @($response.items | ForEach-Object { $_.id.videoId })
}
if (!$VideoId) { throw 'No completed live streams found.' }
foreach ($id in $VideoId) { if ($id -notmatch '^[A-Za-z0-9_-]{11}$') { throw 'Invalid YouTube video ID.' } }

$result = @(foreach ($id in $VideoId) {
    Write-Host "Checking $id"
    $video = (Get-YouTube "videos?part=snippet,liveStreamingDetails&id=$id").items | Select-Object -First 1
    if (!$video) { Write-Warning "Video not found: $id"; continue }
    try {
        $comments = Get-YouTube "commentThreads?part=snippet&videoId=$id&order=relevance&maxResults=50&textFormat=plainText"
    } catch {
        Write-Warning "Could not read comments for $id"
        continue
    }
    $best = @()
    foreach ($comment in $comments.items) {
        $entries = @(Read-Performances $comment.snippet.topLevelComment.snippet.textDisplay $id)
        if ($entries.Count -gt $best.Count) { $best = $entries }
    }
    # Require multiple song entries to avoid mistaking casual comments for a setlist.
    if ($best.Count -lt 3) { Write-Warning "No setlist found: $id"; continue }
    Write-Host "  Songs: $($best.Count)"
    [pscustomobject]@{
        videoId = $id
        title = $video.snippet.title
        date = if ($video.liveStreamingDetails.actualStartTime) { $video.liveStreamingDetails.actualStartTime } else { $null }
        performances = $best
    }
})
if (!$result.Count) { throw 'No setlists found; output was not changed.' }
$path = [IO.Path]::GetFullPath($Output)
$null = New-Item -ItemType Directory -Path (Split-Path -Parent $path) -Force
$json = ConvertTo-Json -InputObject $result -Depth 8
[IO.File]::WriteAllText($path, $json, [Text.UTF8Encoding]::new($false))
Write-Host "Saved $($result.Count) streams to $path"
