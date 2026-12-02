param(
    [string]$Source = 'D:\ClubnikaData\Performances',
    [string]$Output = (Join-Path $Source 'Songs'),
    [switch]$Preview,
    [string[]]$VideoId = @('m2-9SQVVffw','BsQWgQmxS5w','zzGHFCVG1jU')
)

$ErrorActionPreference = 'Stop'
$ends = @{
    'm2-9SQVVffw' = @(706,1197,1828,2130,2382,2713,3115,3359,3525,3858,4090,4396,4639,5019,5343,5635,5865,6123,6467,6671,7048,7208,7551,7726,7903,8133)
    'BsQWgQmxS5w' = @(416,653,814,1158,1362,1994,2395,2640,2856,3162,3498,3856,4112,4702,4930,5359,5804,5921,6374,6738,6948,7152)
    'zzGHFCVG1jU' = @(405,780,1012,1274,1569,1887,2246,2548,3143,3270,3800,4089,4764,4980,5249,5830,6199,7076,7263,7591,7880,8143,8356,8517,8677)
}
$streams = Get-Content (Join-Path $PSScriptRoot '..\data\performances.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$ffmpeg = if ($Preview) { $null } else { (Get-Command ffmpeg -ErrorAction Stop).Source }
foreach ($id in $VideoId) {
    if (-not $ends.ContainsKey($id)) { throw "Unknown video ID: $id" }
    $stream = $streams | Where-Object videoId -eq $id | Select-Object -First 1
    $songs = @($stream.performances | Sort-Object seconds)
    if ($songs.Count -ne $ends[$id].Count) { throw "Song count changed for $id" }
    $date = ([datetime]$stream.date).ToString('yyyy-MM-dd')
    $audio = @(Get-ChildItem -LiteralPath $Source -File | Where-Object { $_.BaseName.EndsWith("_$id") -and $_.Extension -in '.webm','.m4a','.opus','.mp3' })
    if ($audio.Count -ne 1) { throw "Expected one source audio file for $id" }
    $folder = Join-Path $Output $date
    for ($i = 0; $i -lt $songs.Count; $i++) {
        $song = $songs[$i]
        $start = [int]$song.seconds
        $end = $ends[$id][$i]
        $upper = if ($i + 1 -lt $songs.Count) { $songs[$i+1].seconds } else { $stream.duration }
        if ($end -le $start -or $end -gt $upper) { throw "Invalid range for $id song $($i+1)" }
        $name = ('{0:D2} - {1} - {2}' -f ($i+1),$song.artist,$song.song) -replace '[<>:"/\\|?*\x00-\x1F]','_'
        $target = Join-Path $folder ($name.TrimEnd(' ','.') + '.mp3')
        if ($Preview) {
            [pscustomobject]@{ Date=$date; Song=$song.song; Start=$start; End=$end; Duration=$end-$start }
            continue
        }
        if (Test-Path -LiteralPath $target) { Write-Host "Skip existing: $name"; continue }
        New-Item -ItemType Directory -Path $folder -Force | Out-Null
        $temp = "$target.partial.mp3"
        Write-Host "$date $name ($start-$end)"
        & $ffmpeg -hide_banner -loglevel error -n -ss $start -i $audio[0].FullName -t ($end-$start) -vn -c:a libmp3lame -b:a 192k -metadata "title=$($song.song)" -metadata "artist=$($song.artist)" -metadata "album=Nika $date" $temp
        if ($LASTEXITCODE -ne 0) { throw "FFmpeg failed: $name" }
        Move-Item -LiteralPath $temp -Destination $target -ErrorAction Stop
    }
}
