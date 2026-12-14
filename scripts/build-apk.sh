#!/usr/bin/env bash
# Builds a debug APK with the API address baked in (Linux/macOS; needs Node 22, JDK 21, Android SDK).
# Usage: scripts/build-apk.sh https://xxxx.ngrok-free.app
set -euo pipefail
API_URL="${1:?usage: scripts/build-apk.sh <api-url>}"
cd "$(dirname "$0")/../mobile"
npm ci
VITE_API_BASE_URL="${API_URL%/}" npm run cap:sync
(cd android && ./gradlew assembleDebug)
VERSION=$(sed -n 's/.*versionCode \([0-9]*\).*/\1/p' android/app/build.gradle)
OUT=android/app/build/outputs/apk/debug
cp "$OUT/app-debug.apk" "$OUT/FinWise-v$VERSION.apk"
echo "APK: $(pwd)/$OUT/FinWise-v$VERSION.apk (API: ${API_URL%/})"
