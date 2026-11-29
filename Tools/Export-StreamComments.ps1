#requires -Version 5.1
<#
.SYNOPSIS
  Export pinned comments and covers of completed YouTube streams, without downloading video.
.EXAMPLE
  .\Tools\Export-StreamComments.ps1 -Limit 3
.EXAMPLE
  .\Tools\Export-StreamComments.ps1
.EXAMPLE
  .\Tools\Export-StreamComments.ps1 -RefreshLatest 5
.EXAMPLE
  .\Tools\Export-StreamComments.ps1 -AllComments
.EXAMPLE
  .\Tools\Export-StreamComments.ps1 -ChannelUrl 'https://www.youtube.com/@HANDLE/streams'
.NOTES
  Save this script in Clubnika\Tools, next to yt-dlp.exe.
  By default, Firefox cookies are used; specify -Browser none for anonymous access.
  By default only the first top-sorted comment is requested and saved if pinned.
  -AllComments requests every top-level comment, without replies.
  Video, audio and live chat are never downloaded. Existing full archives are preserved.
  Output is outside the website repository. Existing successful records are skipped.
#>
[CmdletBinding()]
param(
    [string]$ChannelUrl = '',
    [string]$OutputRoot = 'D:\ClubnikaData\streams',
    [string]$YtDlp = '',
    [string]$Browser = 'firefox',
    [ValidateRange(0, 100000)] [int]$Limit = 0,
    [ValidateRange(0, 100000)] [int]$RefreshLatest = 0,
    [ValidateRange(1, 300)] [int]$DelaySeconds = 5,
    [switch]$UseCachedInventory,
    [switch]$AllComments
)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$previousEncoding = [Console]::OutputEncoding
[Console]::OutputEncoding = $utf8

function Save-Json($Path, $Value) {
    $tmp = "$Path.$([Guid]::NewGuid().ToString('N')).tmp"
    $json = ConvertTo-Json -InputObject $Value -Depth 30
    [IO.File]::WriteAllText($tmp, $json, $utf8)
    if ([IO.File]::Exists($Path)) {
        [IO.File]::Replace($tmp, $Path, [NullString]::Value)
    } else {
        [IO.File]::Move($tmp, $Path)
    }
}

function Read-Json($Path) {
    return (Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | ConvertFrom-Json)
}

function Invoke-Dlp([string[]]$DlpArgs, [string]$LogPath) {
    # Native stderr redirection creates ErrorRecords in Windows PowerShell 5.1.
    # Treat stderr as diagnostic output and use the native exit code instead.
    $ErrorActionPreference = 'Continue'
    $output = @(& $script:exe @DlpArgs 2> $LogPath)
    $code = $LASTEXITCODE
    $log = if (Test-Path -LiteralPath $LogPath) {
        Get-Content -LiteralPath $LogPath -Raw
    } else { '' }
    return [pscustomobject]@{
        ExitCode = $code
        Output = ($output -join "`n")
        Log = [string]$log
    }
}

function Test-Blocked([string]$Message) {
    return ($Message -match '(?i)HTTP Error 429|too many requests|rate[- ]limit|confirm you.re not a bot|sign in to confirm|try again later')
}

function Is-ActiveStream($Item) {
    return ($Item.is_live -eq $true -or $Item.live_status -in @('is_live', 'is_upcoming', 'post_live'))
}

function Get-ArchiveRecord([string]$Id) {
    $recordPath = Join-Path $commentsDir "$Id.json"
    if (-not (Test-Path -LiteralPath $recordPath -PathType Leaf)) { return $null }
    try {
        $record = Read-Json $recordPath
        if ($record.id -eq $Id -and $record.complete -eq $true -and $record.commentStatus -in @('ok','disabled')) { return $record }
    } catch { }
    return $null
}

function Test-Complete([string]$Id, $Record) {
    if ($null -eq $Record) { return $false }
    try {
        if ($AllComments -and $record.commentMode -eq 'pinned') { return $false }
        if (-not $AllComments -and $record.pinnedStatus -eq 'unknown') { return $false }
        if ($record.cover -notmatch ('^covers/' + [regex]::Escape($Id) + '\.(jpg|jpeg|png|webp|avif)$')) { return $false }
        $coverPath = Join-Path $root ($record.cover -replace '/', [string][IO.Path]::DirectorySeparatorChar)
        return ((Test-Path -LiteralPath $coverPath -PathType Leaf) -and (Get-Item -LiteralPath $coverPath).Length -gt 0)
    } catch { return $false }
}

try {
    if (-not $YtDlp) {
        $local = Join-Path $PSScriptRoot 'yt-dlp.exe'
        $parent = Join-Path (Split-Path -Parent $PSScriptRoot) 'yt-dlp.exe'
        if (Test-Path -LiteralPath $local -PathType Leaf) { $YtDlp = $local }
        elseif (Test-Path -LiteralPath $parent -PathType Leaf) { $YtDlp = $parent }
        else { $YtDlp = 'yt-dlp' }
    }
    $command = Get-Command $YtDlp -CommandType Application -ErrorAction Stop | Select-Object -First 1
    $script:exe = $command.Source

    $root = [IO.Path]::GetFullPath($OutputRoot)
    $commentsDir = Join-Path $root 'comments'
    $coversDir = Join-Path $root 'covers'
    $workDir = Join-Path $root '.work'
    $logsDir = Join-Path $root 'logs'
    foreach ($dir in @($root, $commentsDir, $coversDir, $workDir, $logsDir)) {
        [void](New-Item -ItemType Directory -Path $dir -Force)
    }
    $inventoryPath = Join-Path $root 'streams-inventory.json'
    $runId = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    $common = @('--ignore-config', '--encoding', 'utf-8', '--no-progress', '--retries', '3', '--extractor-retries', '3', '--sleep-requests', '1')
    if ($Browser -and $Browser -ne 'none') { $common += @('--cookies-from-browser', $Browser) }

    if ($UseCachedInventory) {
        if (-not (Test-Path -LiteralPath $inventoryPath -PathType Leaf)) { throw 'No cached inventory. Run without -UseCachedInventory first.' }
        $inventory = Read-Json $inventoryPath
        if ($ChannelUrl -and $ChannelUrl.TrimEnd('/') -ne [string]$inventory.channelUrl) {
            throw 'The cached inventory belongs to another channel URL. Run without -UseCachedInventory.'
        }
    } else {
        # Recover the official channel URL from a known Nika stream if no URL
        # was specified. After the first run the inventory retains that URL.
        if (-not $ChannelUrl -and (Test-Path -LiteralPath $inventoryPath -PathType Leaf)) {
            try { $ChannelUrl = (Read-Json $inventoryPath).channelUrl } catch { }
        }
        if (-not $ChannelUrl) {
            Write-Host 'Resolving the channel from a known Nika stream...'
            $anchorArgs = $common + @('--no-playlist', '--skip-download', '--ignore-no-formats-error', '--print', 'channel_url', 'https://www.youtube.com/watch?v=GIOv4nqFVv4')
            $anchor = Invoke-Dlp $anchorArgs (Join-Path $logsDir "$runId-channel.log")
            if ($anchor.ExitCode -ne 0) { throw 'Could not resolve the channel. Supply -ChannelUrl with the YouTube channel URL. See logs.' }
            $resolved = @($anchor.Output -split '\r?\n' | Where-Object { $_ -match '^https://(www\.)?youtube\.com/(channel/UC[\w-]+|@[^/\s]+)/?$' })
            if ($resolved.Count -ne 1) { throw 'Could not resolve the channel URL. Supply -ChannelUrl explicitly.' }
            $ChannelUrl = $resolved[0]
        }
        $ChannelUrl = ($ChannelUrl.Trim().TrimEnd('/') -replace '/(videos|featured|shorts|streams|live|community|playlists)$', '') + '/streams'
        if ($ChannelUrl -notmatch '^https?://(www\.)?youtube\.com/(?:@[^/?#\s]+|channel/UC[\w-]+|c/[^/?#\s]+|user/[^/?#\s]+)/streams$') {
            throw 'Supply a YouTube channel or /streams URL, not an individual video URL.'
        }
        Write-Host "Listing streams: $ChannelUrl"
        $listArgs = $common + @('--flat-playlist', '--dump-single-json', '--skip-download', '--no-write-comments', '--no-write-thumbnail', $ChannelUrl)
        $listed = Invoke-Dlp $listArgs (Join-Path $logsDir "$runId-inventory.log")
        if ($listed.ExitCode -ne 0 -or (Test-Blocked $listed.Log)) { throw "Could not obtain the stream inventory. See $runId-inventory.log. Previous inventory was preserved." }
        $playlist = ConvertFrom-Json -InputObject $listed.Output
        if (-not $playlist.PSObject.Properties['entries']) { throw 'The URL did not return a stream list.' }
        $seen = New-Object 'System.Collections.Generic.HashSet[string]'
        $entries = @(foreach ($item in $playlist.entries) {
            if ($item.id -match '^[A-Za-z0-9_-]{11}$' -and $seen.Add([string]$item.id)) {
                [pscustomobject]@{
                    id = [string]$item.id
                    title = $item.title
                    live_status = $item.live_status
                    is_live = $item.is_live
                    duration = $item.duration
                    url = "https://www.youtube.com/watch?v=$($item.id)"
                }
            }
        })
        if ($entries.Count -eq 0) { throw 'No streams were returned. Previous inventory was preserved.' }
        $inventory = [ordered]@{
            channelUrl = $ChannelUrl
            fetchedAt = [DateTime]::UtcNow.ToString('o')
            count = $entries.Count
            streams = $entries
        }
        Save-Json $inventoryPath $inventory
    }

    $streams = @($inventory.streams | Where-Object { $_.id -match '^[A-Za-z0-9_-]{11}$' -and -not (Is-ActiveStream $_) })
    Write-Host "Found $($streams.Count) past stream candidates. Output: $root"
    $commentArgs = if ($AllComments) { 'youtube:comment_sort=top;max_comments=all,all,0,0' }
                   else { 'youtube:comment_sort=top;max_comments=1,1,0,0' }
    Write-Host $(if ($AllComments) { 'Mode: all top-level comments.' } else { 'Mode: pinned comment only.' })
    $refreshIds = @()
    if ($RefreshLatest -gt 0) { $refreshIds = @($streams | Select-Object -First $RefreshLatest | ForEach-Object { $_.id }) }
    $attempted = 0; $saved = 0; $skipped = 0; $failed = 0; $active = 0
    $pinnedFound = 0; $pinnedMissing = 0; $pinnedDisabled = 0; $pinnedUnknown = 0
    $stopped = $false

    foreach ($stream in $streams) {
        $id = [string]$stream.id
        $previousRecord = Get-ArchiveRecord $id
        if ($id -notin $refreshIds -and (Test-Complete $id $previousRecord)) { $skipped++; continue }
        # A version-1 record with no commentMode is an existing full archive.
        $preserveFull = (-not $AllComments -and $null -ne $previousRecord -and $previousRecord.commentMode -ne 'pinned')
        if ($Limit -gt 0 -and $attempted -ge $Limit) { break }
        if ($attempted -gt 0) { Start-Sleep -Seconds $DelaySeconds }
        $attempted++
        Write-Host "[$attempted] $id - $($stream.title)"

        $stage = Join-Path $workDir "$id-$([Guid]::NewGuid().ToString('N'))"
        [void](New-Item -ItemType Directory -Path $stage)
        $logPath = Join-Path $logsDir "$runId-$id.log"
        $stageTemplate = Join-Path $stage '%(id)s.%(ext)s'
        $downloadArgs = $common + @(
            '--no-playlist', '--skip-download', '--ignore-no-formats-error',
            '--write-info-json', '--write-comments', '--write-thumbnail',
            '--extractor-args', $commentArgs,
            '-o', $stageTemplate, "https://www.youtube.com/watch?v=$id"
        )

        try {
            $result = Invoke-Dlp $downloadArgs $logPath
            if (Test-Blocked ($result.Log + "`n" + $result.Output)) {
                $stopped = $true
                throw 'YouTube requested a pause or sign-in. The batch will stop; try again later.'
            }
            if ($result.ExitCode -ne 0) { throw "yt-dlp exit code $($result.ExitCode)." }
            $infoPath = Join-Path $stage "$id.info.json"
            if (-not (Test-Path -LiteralPath $infoPath -PathType Leaf)) { throw 'No metadata JSON was downloaded.' }
            $info = Read-Json $infoPath
            if ($info.id -ne $id) { throw 'Unexpected video ID in returned metadata.' }
            if (Is-ActiveStream $info) {
                $active++
                Write-Host '  Skipped: stream is not yet finished.'
                Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
                continue
            }

            $diagnostic = $result.Log + "`n" + $result.Output
            $disabled = $diagnostic -match '(?i)comments (?:are|have been) disabled|comments turned off|video has comments disabled'
            if (-not $disabled -and $diagnostic -match '(?i)(?:unable|failed|error|incomplete|timeout).{0,100}comments|comments.{0,100}(?:unable|failed|incomplete|timeout)') {
                throw 'Comment extraction may be incomplete; will retry next run.'
            }
            if (-not $disabled -and (-not $info.PSObject.Properties['comments'] -or $null -eq $info.comments)) {
                if ($null -eq $info.comment_count -or $info.comment_count -ne 0) { throw 'Comment extraction did not return a comments array.' }
            }
            $commentIds = New-Object 'System.Collections.Generic.HashSet[string]'
            $comments = @(foreach ($comment in $info.comments) {
                if ($null -ne $comment -and (-not $comment.parent -or $comment.parent -eq 'root')) {
                    if (-not $comment.id -or $commentIds.Add([string]$comment.id)) { $comment }
                }
            })
            if (-not $disabled -and $comments.Count -eq 0 -and $info.comment_count -gt 0) { throw 'No top-level comments returned despite a nonzero reported count.' }

            $pinned = $comments | Where-Object { $_.is_pinned -eq $true } | Select-Object -First 1
            $pinnedStatus = if ($disabled) { 'disabled' }
                elseif ($null -ne $pinned) { 'found' }
                elseif (@($comments | Where-Object { $null -eq $_.is_pinned }).Count -gt 0) { 'unknown' }
                else { 'missing' }
            if (-not $AllComments) {
                # Do not store a random top comment when no pin was found.
                $comments = @(if ($null -ne $pinned) { $pinned })
            }
            $commentMode = if ($AllComments) { 'all' } else { 'pinned' }
            $commentStatus = if ($disabled) { 'disabled' } else { 'ok' }
            $fetchedAt = [DateTime]::UtcNow.ToString('o')
            $pinnedFetchedAt = $fetchedAt
            if ($preserveFull) {
                # Refresh pin metadata without discarding the older full archive.
                $comments = @($previousRecord.comments | Where-Object { $null -ne $_ })
                $commentMode = 'all'
                $commentStatus = $previousRecord.commentStatus
                $fetchedAt = $previousRecord.fetchedAt
            }

            $cover = Get-ChildItem -LiteralPath $stage -File | Where-Object {
                $_.BaseName -eq $id -and $_.Extension -match '^\.(jpg|jpeg|png|webp|avif)$' -and $_.Length -gt 0
            } | Select-Object -First 1
            if (-not $cover) { throw 'No cover image was downloaded.' }
            $coverName = $id + $cover.Extension.ToLowerInvariant()
            $coverPath = Join-Path $coversDir $coverName
            if ([IO.File]::Exists($coverPath)) { [IO.File]::Replace($cover.FullName, $coverPath, [NullString]::Value) }
            else { [IO.File]::Move($cover.FullName, $coverPath) }

            $date = if ($info.release_date) { [string]$info.release_date } else { [string]$info.upload_date }
            if ($date -match '^\d{8}$') { $date = $date.Substring(0,4) + '-' + $date.Substring(4,2) + '-' + $date.Substring(6,2) }
            $record = [ordered]@{
                schemaVersion = 2
                complete = $true
                id = $id
                title = $info.title
                date = $date
                uploadDate = $info.upload_date
                releaseTimestamp = $info.release_timestamp
                timestamp = $info.timestamp
                duration = $info.duration
                url = "https://www.youtube.com/watch?v=$id"
                channel = $info.channel
                channelId = $info.channel_id
                cover = "covers/$coverName"
                thumbnailUrl = $info.thumbnail
                views = $info.view_count
                likes = $info.like_count
                reportedCommentCount = $info.comment_count
                commentMode = $commentMode
                commentStatus = $commentStatus
                commentCount = $comments.Count
                fetchedAt = $fetchedAt
                comments = $comments
                pinnedStatus = $pinnedStatus
                pinnedComment = $pinned
                pinnedFetchedAt = $pinnedFetchedAt
            }
            Save-Json (Join-Path $commentsDir "$id.json") $record
            $saved++
            switch ($pinnedStatus) {
                'found' { $pinnedFound++ }
                'missing' { $pinnedMissing++ }
                'disabled' { $pinnedDisabled++ }
                'unknown' { $pinnedUnknown++; Write-Warning 'yt-dlp did not provide is_pinned; retry after updating yt-dlp.' }
            }
            Write-Host "  Saved: $($comments.Count) archived comments; pinned: $pinnedStatus; $coverName"
            # Delete only our own successfully processed temporary directory.
            Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
        } catch {
            $failed++
            Write-Warning "$id : $($_.Exception.Message) Log: $logPath"
            if ($stopped) { break }
            # The previous successful archive record, if any, remains usable.
            # Failed staged data is retained in .work for inspection.
        }
    }

    Write-Host ''
    Write-Host "Attempted: $attempted | Saved: $saved | Already complete: $skipped | Not finished: $active | Failed: $failed"
    Write-Host "Pinned (newly processed): Found $pinnedFound | Missing $pinnedMissing | Disabled $pinnedDisabled | Unknown $pinnedUnknown"
    Write-Host "Comments: $commentsDir"
    Write-Host "Covers:   $coversDir"
    if ($stopped) { Write-Warning 'Stopped early; rerun later to continue.' }
    elseif ($failed -gt 0) { Write-Warning 'Unarchived items will be retried on the next run. Repeat -RefreshLatest for failed refreshes.' }
} finally {
    [Console]::OutputEncoding = $previousEncoding
}
