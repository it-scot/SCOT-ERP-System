@echo off
REM Starts PostgreSQL + Adminer in Docker, then opens NestJS and Next.js in new terminals.

cd /d "%~dp0"

echo Starting Docker containers (PostgreSQL + Adminer)...
docker compose up -d
if errorlevel 1 (
  echo Failed to start Docker containers. Is Docker Desktop running?
  pause
  exit /b 1
)

echo Waiting for PostgreSQL to be ready...
timeout /t 5 /nobreak >nul

echo Starting NestJS backend...
start "SCOT Backend" /D "%~dp0backend" cmd /k "npm run start:dev"

echo Starting Next.js frontend...
start "SCOT Frontend" /D "%~dp0frontend" cmd /k "npm run dev"

echo.
echo SCOT Campus ERP is starting.
echo.
echo   Frontend:  http://localhost:3000
echo   Backend:   http://localhost:3001
echo   Adminer:   http://localhost:8080
echo   Postgres:  localhost:5432
echo.
echo   Adminer login: System=PostgreSQL  Server=postgres  User=scot  Password=scot123  Database=scot_erp
echo.
pause
