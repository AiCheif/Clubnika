#requires -Version 7.0
param(
    [string]$Root = 'D:\ClubnikaData\Performances',
    [switch]$SkipExport,
    [switch]$NoClipboard,
    [string]$OutputPath
)

$ErrorActionPreference = 'Stop'
if (!$SkipExport) {
    & (Join-Path $PSScriptRoot 'Split-Audio.ps1') -Root $Root -ExportCatalog
}

$folder = Join-Path $Root 'Songs'
$catalogPath = Join-Path $folder 'telegram-audio-linked.json'
$catalog = Get-Content -LiteralPath $catalogPath -Raw -Encoding UTF8 | ConvertFrom-Json -AsHashtable
if ($catalog.pending) { throw 'Unresolved pending upload. Check the Telegram catalog first.' }
$tracks = @($catalog.tracks | Where-Object { $_ })
if (!$tracks.Count) { throw 'Catalog is empty.' }
$ids = @{}
foreach ($track in $tracks) {
    if ([string]$track.message_id -notmatch '^\d+$' -or !$track.file_id) { throw "Invalid Telegram metadata: $($track.path)" }
    if ($ids.ContainsKey([string]$track.message_id)) { throw "Duplicate message ID: $($track.message_id)" }
    $ids[[string]$track.message_id] = $true
    if (!$track.videoId) { Write-Warning "No video match: $($track.path)" }
}
# Only include fields required by the Worker; never include bot credentials.
$data = @{tracks = @($tracks | ForEach-Object {
    $t = $_
    $entry = [ordered]@{}
    foreach ($field in @('message_id','file_id','title','artist','date','duration','bytes','videoId','startSeconds','endSeconds','youtubeUrl')) {
        $entry[$field] = $t[$field]
    }
    $entry
})} | ConvertTo-Json -Depth 10 -Compress

$code = "const data = $data;`n" + @'
const tracks = data.tracks;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "/catalog.json") {
      return Response.json({
        version: 1,
        tracks: tracks.map(t => ({
          id: String(t.message_id),
          title: t.title,
          artist: t.artist,
          date: t.date,
          duration: t.duration,
          bytes: t.bytes,
          url: "/audio/" + t.message_id,
          videoId: t.videoId,
          startSeconds: t.startSeconds,
          endSeconds: t.endSeconds,
          youtubeUrl: t.youtubeUrl
        }))
      }, {headers: {"Access-Control-Allow-Origin": "*"}});
    }

    if (!["GET", "HEAD"].includes(request.method)) {
      return new Response("Method not allowed", {status: 405});
    }

    const match = url.pathname.match(/^\/audio\/(\d+)$/);
    const track = match && tracks.find(t => String(t.message_id) === match[1]);

    if (!track) {
      return new Response("Not found", {status: 404});
    }

    const token = env.TELEGRAM_BOT_TOKEN;

    try {
      const result = await fetch(
        `https://api.telegram.org/bot${token}/getFile`,
        {
          method: "POST",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify({file_id: track.file_id})
        }
      );

      const file = await result.json();
      if (!file.ok) {
        return new Response("Audio unavailable", {status: 502});
      }

      const headers = new Headers();
      const range = request.headers.get("Range");
      if (range) headers.set("Range", range);

      const audio = await fetch(
        `https://api.telegram.org/file/bot${token}/${file.result.file_path}`,
        {headers, method: request.method, redirect: "manual"}
      );

      if (![200, 206, 416].includes(audio.status)) {
        return new Response("Audio unavailable", {status: 502});
      }

      const responseHeaders = new Headers();
      responseHeaders.set("Content-Type", "audio/mpeg");
      for (const name of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
        const value = audio.headers.get(name);
        if (value) responseHeaders.set(name, value);
      }

      return new Response(request.method === "HEAD" ? null : audio.body, {
        status: audio.status,
        headers: responseHeaders
      });
    } catch {
      return new Response("Audio unavailable", {status: 502});
    }
  }
};
'@

$output = if ($OutputPath) { $OutputPath } else { Join-Path $folder 'audio-worker.js' }
Set-Content -LiteralPath $output -Value $code -Encoding utf8
Write-Host "Worker generated: $output" -ForegroundColor Green
Write-Host "Tracks: $($tracks.Count)"
if (!$NoClipboard) {
    Set-Clipboard -Value $code
    Write-Host 'Copied to clipboard. Paste into Cloudflare Worker and click Deploy.' -ForegroundColor Green
}
