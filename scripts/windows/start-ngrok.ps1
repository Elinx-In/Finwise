# Publishes the local API (port 8000) through ngrok and prints the HTTPS address to build into the APK.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\windows\start-ngrok.ps1 [-Domain your-name.ngrok-free.app]
# With your free static ngrok domain (dashboard.ngrok.com → Domains) the address never changes,
# so the APK does not need rebuilding.
param([string]$Domain = "")
$ErrorActionPreference = "Stop"
Set-Location (Resolve-Path "$PSScriptRoot\..\..")

$ngrokArgs = @("http", "8000", "--log", "stdout")
if ($Domain) { $ngrokArgs += @("--url", "https://$Domain") }
Start-Process -FilePath "ngrok" -ArgumentList $ngrokArgs -WindowStyle Minimized

$url = $null
for ($i = 0; $i -lt 30 -and -not $url; $i++) {
    Start-Sleep -Seconds 1
    try {
        $tunnels = (Invoke-RestMethod -Uri "http://127.0.0.1:4040/api/tunnels" -TimeoutSec 2).tunnels
        $url = ($tunnels | Where-Object { $_.public_url -like "https://*" } | Select-Object -First 1).public_url
    } catch { }
}
if (-not $url) { throw "ngrok did not start. Run 'ngrok http 8000' manually to see the error." }

Set-Content -Path ".ngrok-url" -Value $url -NoNewline
Write-Host "Public API address: $url"
$health = Invoke-RestMethod -Uri "$url/health" -Headers @{ "ngrok-skip-browser-warning" = "true" }
Write-Host "Health through ngrok: $($health.status)"
Write-Host "Next: scripts\windows\build-apk.ps1 -ApiUrl $url  (or enter it in the app: Settings -> Account & Sync)"
