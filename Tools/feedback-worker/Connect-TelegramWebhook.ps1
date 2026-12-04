param(
    [string]$WorkerUrl = 'https://clubnika-feedback.aicheif.workers.dev'
)
$ErrorActionPreference = 'Stop'
$address = [Uri]$WorkerUrl
if ($address.Scheme -ne 'https' -or $address.UserInfo -or $address.Query -or $address.Fragment) {
    throw 'WorkerUrl must be an HTTPS address without credentials or query parameters.'
}
$tokenSecure = Read-Host 'Telegram bot token' -AsSecureString
$token = [System.Net.NetworkCredential]::new('', $tokenSecure).Password
if ($token -notmatch '^\d+:[A-Za-z0-9_-]+$') { throw 'Invalid Telegram token format.' }
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = [byte[]]::new(32)
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$secret = -join ($bytes | ForEach-Object { $_.ToString('x2') })
Push-Location $PSScriptRoot
try {
    $secret | npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
    if ($LASTEXITCODE -ne 0) { throw 'Failed to save webhook secret in Cloudflare.' }
    $payload = @{ url = $WorkerUrl.TrimEnd('/') + '/telegram'; secret_token = $secret; allowed_updates = @('message') } | ConvertTo-Json -Compress
    try {
        $result = Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$token/setWebhook" -ContentType 'application/json' -Body $payload
    } catch { throw 'Telegram webhook registration failed. Check bot token and Worker URL.' }
    if (-not $result.ok) { throw 'Telegram rejected webhook registration.' }
    Write-Host 'Telegram webhook connected.'
} finally {
    Pop-Location
    Remove-Variable token, tokenSecure, secret, payload -ErrorAction SilentlyContinue
}
