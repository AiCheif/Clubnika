#requires -Version 7.0
param(
    [string]$Source = 'D:\ClubnikaData\Performances\Songs',
    [string]$Channel,
    [string]$Catalog,
    [ValidateRange(1,3600)][int]$DelaySeconds = 4,
    [ValidateRange(0,100000)][int]$Limit = 0,
    [switch]$Preview
)

$ErrorActionPreference = 'Stop'
$Source = (Resolve-Path -LiteralPath $Source).Path
if (-not $Catalog) { $Catalog = Join-Path $Source 'telegram-audio.json' }
$Catalog = [IO.Path]::GetFullPath($Catalog)
$files = @(Get-ChildItem -LiteralPath $Source -Recurse -File -Filter '*.mp3' |
    Where-Object { $_.Name -notlike '*.partial.mp3' } | Sort-Object FullName)
if (!$files.Count) { throw 'No MP3 files found.' }

function Get-Track($file) {
    $parts = $file.BaseName -split ' - ', 3
    $artist = if ($parts.Count -eq 3) { $parts[1] } else { '' }
    $title = if ($parts.Count -eq 3) { $parts[2] } else { $file.BaseName }
    [ordered]@{
        path = [IO.Path]::GetRelativePath($Source,$file.FullName).Replace('\','/')
        date = $file.Directory.Name
        title = $title
        artist = $artist
        bytes = $file.Length
    }
}

if ($Preview) {
    $files | ForEach-Object { [pscustomobject](Get-Track $_) }
    Write-Host "Found $($files.Count) MP3 files."
    return
}

if (!$Channel) { $Channel = Read-Host 'Channel @username or numeric -100... ID' }
$Channel = $Channel.Trim()
if ($Channel -notmatch '^(@[A-Za-z0-9_]+|-100\d+)$') { throw 'Invalid channel identifier.' }
$token = $env:TELEGRAM_BOT_TOKEN
if (!$token) {
    $secret = Read-Host 'Telegram bot token' -AsSecureString
    $token = [System.Net.NetworkCredential]::new('', $secret).Password
}
if ($token -notmatch '^\d+:[A-Za-z0-9_-]+$') { throw 'Invalid bot token format.' }
$base = "https://api.telegram.org/bot$token"

function Invoke-Telegram([string]$method, [hashtable]$form) {
    while ($true) {
        try {
            if ($form.Count) {
                $r = Invoke-RestMethod -Uri "$base/$method" -Method Post -Form $form -TimeoutSec 300 -SkipHttpErrorCheck
            } else {
                $r = Invoke-RestMethod -Uri "$base/$method" -Method Get -TimeoutSec 60 -SkipHttpErrorCheck
            }
        } catch {
            throw "Telegram request $method failed or timed out. Check the channel before retrying an upload."
        }
        if ($r.ok) { return $r.result }
        if ($r.error_code -eq 429 -and $r.parameters.retry_after) {
            $wait = [int]$r.parameters.retry_after + 1
            Write-Host "Telegram rate limit: waiting $wait seconds."
            Start-Sleep -Seconds $wait
            continue
        }
        throw "Telegram $method error $($r.error_code): $($r.description)"
    }
}

$bot = Invoke-Telegram 'getMe' @{}
$chat = Invoke-Telegram 'getChat' @{chat_id=$Channel}
if ($chat.type -ne 'channel') { throw 'The target must be a Telegram channel.' }
$member = Invoke-Telegram 'getChatMember' @{chat_id=[string]$chat.id;user_id=[string]$bot.id}
if ($member.status -ne 'creator' -and ($member.status -ne 'administrator' -or !$member.can_post_messages)) {
    throw 'Add the bot as a channel administrator with permission to post.'
}

$dir = Split-Path -Parent $Catalog
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$lock = [IO.File]::Open("$Catalog.lock", [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
try {
    if (Test-Path -LiteralPath $Catalog) {
        $state = Get-Content -LiteralPath $Catalog -Raw -Encoding UTF8 | ConvertFrom-Json -AsHashtable
        if ([string]$state.bot_id -ne [string]$bot.id -or [string]$state.chat_id -ne [string]$chat.id) {
            throw 'Catalog belongs to a different bot or channel. Use a different -Catalog path.'
        }
    } else {
        $state = [ordered]@{version=1;bot_id=[string]$bot.id;chat_id=[string]$chat.id;pending=$null;tracks=@()}
    }
    function Save-Catalog {
        $state | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath "$Catalog.tmp" -Encoding utf8
        [IO.File]::Move("$Catalog.tmp",$Catalog,$true)
    }
    if ($state.pending) {
        throw "Previous upload has uncertain status: $($state.pending.path). Check the channel before clearing the pending field in the JSON file."
    }
    $known = @{}
    foreach ($track in $state.tracks) { $known[$track.path] = $track.sha256 }
    Write-Host "Target: $($chat.title) ($($chat.id)); found $($files.Count) files."
    if ((Read-Host 'Type YES to upload to this channel') -cne 'YES') { return }
    $sent = 0
    foreach ($file in $files) {
        $track = Get-Track $file
        $track.sha256 = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
        if ($known.ContainsKey($track.path)) {
            if ($known[$track.path] -ne $track.sha256) { Write-Warning "Changed file skipped: $($track.path)" }
            else { Write-Host "Skip: $($track.path)" }
            continue
        }
        # getFile on the cloud Bot API has a 20 MB download limit.
        if ($file.Length -gt 20MB) { Write-Warning "Over 20 MB, skipped: $($track.path)"; continue }
        $state.pending = $track
        Save-Catalog
        $form = @{
            chat_id = [string]$chat.id
            audio = $file
            title = $track.title
            caption = $track.date
            disable_notification = 'true'
        }
        if ($track.artist) { $form.performer = $track.artist }
        Write-Host "Uploading: $($track.path)"
        $message = Invoke-Telegram 'sendAudio' $form
        $track.file_id = $message.audio.file_id
        $track.file_unique_id = $message.audio.file_unique_id
        $track.message_id = $message.message_id
        $track.duration = $message.audio.duration
        $state.tracks = @($state.tracks) + @($track)
        $state.pending = $null
        Save-Catalog
        $known[$track.path] = $track.sha256
        $sent++
        if ($Limit -gt 0 -and $sent -ge $Limit) { break }
        Start-Sleep -Seconds $DelaySeconds
    }
    Write-Host "Uploaded: $sent. Catalog tracks: $($state.tracks.Count)."
    Write-Host "Catalog: $Catalog"
} finally {
    $lock.Dispose()
    $token = $null
}
