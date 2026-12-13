#!/usr/bin/env bash
# Builds a debug APK with the API address baked in (Linux/macOS; needs Node 22, JDK 21, Android SDK).
# Usage: scripts/build-apk.sh https://xxxx.ngrok-free.app
set -euo pipefail
API_URL="${1:?usage: scripts/build-apk.sh <api-url>}"
cd "$(dirname "$0")/../mobile"
npm ci
VITE_API_BASE_URL="${API_URL%/}" npm run cap:sync
(cd android && ./gradlew assembleDebug)
echo "APK: $(pwd)/android/app/build/outputs/apk/debug/app-debug.apk (API: ${API_URL%/})"
