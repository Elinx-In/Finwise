# Starts PostgreSQL + the FinWise API on http://localhost:8000 with Docker Desktop.
# Usage (from the repo root):  powershell -ExecutionPolicy Bypass -File scripts\windows\start-local.ps1
$ErrorActionPreference = "Stop"
Set-Location (Resolve-Path "$PSScriptRoot\..\..")

docker info *> $null
if ($LASTEXITCODE -ne 0) { throw "Docker Desktop is not running. Start it and try again." }

# A PostgreSQL installed on Windows usually holds 5432; publish the container's database on 5433 instead.
if (-not $env:FINWISE_DB_PORT -and (Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue)) {
    $env:FINWISE_DB_PORT = "5433"
    Write-Host "Port 5432 is in use; the FinWise database is published on 127.0.0.1:5433"
}

docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw "docker compose failed" }

Write-Host "Waiting for the API..."
for ($i = 0; $i -lt 60; $i++) {
    try {
        $health = Invoke-RestMethod -Uri "http://localhost:8000/health" -TimeoutSec 3
        if ($health.status -eq "ok") {
            Write-Host "API is up: http://localhost:8000  (docs: http://localhost:8000/docs)"
            exit 0
        }
    } catch { Start-Sleep -Seconds 2 }
}
docker compose logs api --tail 50
throw "API did not become healthy"
