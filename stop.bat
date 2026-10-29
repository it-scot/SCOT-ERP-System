@echo off
REM Stops PostgreSQL + Adminer containers and closes the frontend/backend Node processes.

cd /d "%~dp0"

echo Stopping Docker containers...
docker compose down

echo Stopping frontend and backend processes...
taskkill /FI "WINDOWTITLE eq SCOT Backend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq SCOT Frontend*" /T /F >nul 2>&1

for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3000" ^| findstr "LISTENING"') do taskkill /PID %%p /F >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3001" ^| findstr "LISTENING"') do taskkill /PID %%p /F >nul 2>&1

echo.
echo SCOT Campus ERP stopped.
echo   Docker containers are down.
echo   Frontend (port 3000) and backend (port 3001) processes were closed.
echo   If a terminal is still open, you can close it manually.
echo.
pause
