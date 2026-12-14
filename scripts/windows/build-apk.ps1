# Builds a debug APK with the API address baked in.
# Needs Node 22, JDK 21 and the Android SDK (Android Studio installs it under %LOCALAPPDATA%\Android\Sdk).
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\windows\build-apk.ps1 [-ApiUrl https://xxxx.ngrok-free.app]
# Without -ApiUrl it uses the address saved by start-ngrok.ps1.
param([string]$ApiUrl = "")
$ErrorActionPreference = "Stop"
$root = Resolve-Path "$PSScriptRoot\..\.."
if (-not $ApiUrl -and (Test-Path "$root\.ngrok-url")) { $ApiUrl = (Get-Content "$root\.ngrok-url" -Raw).Trim() }
if (-not $ApiUrl) { throw "Pass -ApiUrl or run start-ngrok.ps1 first" }
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }

Set-Location "$root\mobile"
$env:VITE_API_BASE_URL = $ApiUrl.TrimEnd("/")
npm ci
if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
npm run cap:sync
if ($LASTEXITCODE -ne 0) { throw "web build / cap sync failed" }
Set-Location android
.\gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) { throw "Gradle build failed (JDK 21 is required: set JAVA_HOME)" }

$version = (Select-String -Path "$root\mobile\android\app\build.gradle" -Pattern 'versionName "(.*)"').Matches[0].Groups[1].Value
$out = "$root\mobile\android\app\build\outputs\apk\debug"
$apk = "$out\FinWise-v$version.apk"
Copy-Item "$out\app-debug.apk" $apk -Force
Write-Host "APK: $apk  (API: $env:VITE_API_BASE_URL)"
