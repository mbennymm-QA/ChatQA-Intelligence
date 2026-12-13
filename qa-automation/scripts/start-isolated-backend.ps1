$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($env:E2E_DATABASE_FILE)) {
    throw "E2E_DATABASE_FILE must point to the isolated Playwright SQLite database."
}

$backendRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..\backend")
$databaseDirectory = Split-Path -Parent $env:E2E_DATABASE_FILE
New-Item -ItemType Directory -Force -Path $databaseDirectory | Out-Null

# This exact database path is reserved for disposable Playwright test data.
if (Test-Path -LiteralPath $env:E2E_DATABASE_FILE) {
    Remove-Item -LiteralPath $env:E2E_DATABASE_FILE -Force
}

Set-Location $backendRoot
$python = Join-Path $backendRoot ".venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $python)) {
    throw "Backend virtual environment not found. Install backend requirements first."
}

& $python -m alembic upgrade head
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

& $python -m scripts.seed
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

$verifySeed = @'
import os
from sqlalchemy import select
from app.core.security import verify_password
from app.database import SessionLocal
from app.models import User
with SessionLocal() as db:
    user = db.scalar(select(User).where(User.email == os.environ["SEED_ADMIN_EMAIL"]))
    if user is None or user.role != "admin" or not verify_password(os.environ["SEED_ADMIN_PASSWORD"], user.password_hash):
        raise SystemExit("The isolated Playwright administrator seed failed verification.")
'@
$verifyEncoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($verifySeed))
$verifyCommand = "import base64; exec(base64.b64decode('$verifyEncoded'))"
& $python -c $verifyCommand
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

& $python -m uvicorn app.main:app --host 127.0.0.1 --port $env:E2E_API_PORT --no-access-log
exit $LASTEXITCODE
