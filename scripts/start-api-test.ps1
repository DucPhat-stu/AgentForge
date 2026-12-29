<#
.SYNOPSIS
    Khoi dong server API cuc bo tach biet de test bang Postman.
.DESCRIPTION
    Chay FastAPI/uvicorn voi thu muc lam viec `.api-test-env/` de tao va dung
    `.api-test-env/vault/` rieng biet, khong anh huong den `./vault/` chinh.
#>
param(
    [int]$Port = 8001,
    [switch]$Reset
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$PythonExe = Join-Path $RepoRoot ".venv\Scripts\python.exe"
$TestRoot = Join-Path $RepoRoot ".api-test-env"
$TestVault = Join-Path $TestRoot "vault"
$EnvFile = Join-Path $RepoRoot ".env.api-test"

if (-not (Test-Path $PythonExe)) {
    Write-Error "Khong tim thay .venv tai $PythonExe. Hay tao venv va cai project truoc: python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -e '.[test]'"
    exit 1
}

if ($Reset -and (Test-Path $TestVault)) {
    Remove-Item -Path $TestVault -Recurse -Force
    Write-Host "Da xoa vault test cu: $TestVault"
}

if (-not (Test-Path $TestRoot)) {
    New-Item -Path $TestRoot -ItemType Directory -Force | Out-Null
}

# Lay AGENTFORGE_TOKEN tu bien moi truong, file .env.api-test (gitignored), hoac tao moi
$Token = $env:AGENTFORGE_TOKEN
if (-not $Token -and (Test-Path $EnvFile)) {
    $line = Get-Content $EnvFile | Where-Object { $_ -match "^AGENTFORGE_TOKEN=(.+)$" } | Select-Object -First 1
    if ($line -match "^AGENTFORGE_TOKEN=(.+)$") {
        $Token = $Matches[1].Trim()
    }
}
if (-not $Token) {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $Token = [Convert]::ToBase64String($bytes).Replace("+", "-").Replace("/", "_").TrimEnd("=")
    Set-Content -Path $EnvFile -Value "AGENTFORGE_TOKEN=$Token" -Encoding UTF8
    Write-Host "Da tao token test cuc bo va luu vao .env.api-test (da gitignore)."
}

$env:AGENTFORGE_TOKEN = $Token

Write-Host ""
Write-Host "=== AgentForge API Test Server (Isolated) ==="
Write-Host "URL        : http://127.0.0.1:$Port"
Write-Host "Test vault : $TestVault"
Write-Host "Env file   : $EnvFile"
Write-Host "Token      : $Token"
Write-Host "Nhan Ctrl+C de dung server."
Write-Host ""

Push-Location $TestRoot
try {
    & $PythonExe -X utf8=0 -m uvicorn agentforge.api.app:app --host 127.0.0.1 --port $Port
}
finally {
    Pop-Location
}
