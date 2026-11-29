param(
    [datetime]$From = "2026-01-01",
    [datetime]$To = "2026-06-26"
)

$root = Split-Path $PSScriptRoot -Parent
$output = "D:\ClubnikaData\Transcripts"
$ytDlp = Join-Path $PSScriptRoot "yt-dlp.exe"

New-Item -ItemType Directory -Path $output -Force | Out-Null

$data = Get-Content "$root\data\performances.json" -Raw -Encoding UTF8 |
    ConvertFrom-Json

$streams = @(
    $data | ForEach-Object {
        if ($_.value) { $_.value } else { $_ }
    } | Where-Object {
        $_.videoId -and $_.date -and
        ([datetime]$_.date).Date -ge $From.Date -and
        ([datetime]$_.date).Date -le $To.Date
    } | Sort-Object videoId -Unique | Sort-Object date
)

$i = 0

foreach ($stream in $streams) {
    $i++
    $id = $stream.videoId
    $date = ([datetime]$stream.date).ToString("yyyyMMdd")

    Write-Host "[$i/$($streams.Count)] $date - $id"

    if (Test-Path "$output\${date}_${id}.ru.vtt") {
        Write-Host "  Already downloaded" -ForegroundColor Green
        continue
    }

    & $ytDlp --cookies-from-browser firefox --js-runtimes node --ignore-no-formats-error --no-playlist --skip-download --write-auto-subs `
        --sub-langs ru --sub-format vtt `
        -o "$output\${date}_${id}.%(ext)s" `
        "https://www.youtube.com/watch?v=$id"

    Start-Sleep -Seconds 2
}
