@echo off
setlocal
title WorkoutSmart
cd /d "%~dp0web"
if not defined PORT set "PORT=8080"
set "URL=http://127.0.0.1:%PORT%"

where node >nul 2>nul
if errorlevel 1 (
  echo Khong tim thay Node.js. Cai Node.js 26 roi chay lai file nay.
  pause
  exit /b 1
)

if not defined DATABASE_URL (
  echo Hay dat DATABASE_URL cho PostgreSQL. Xem docs/web-multi-user.md.
  pause
  exit /b 1
)
if not exist "..\backend\web\node_modules\pg" (
  call npm.cmd ci --prefix ..\backend\web
  if errorlevel 1 exit /b 1
)

if not exist "node_modules" (
  echo Dang cai phu thuoc...
  call npm.cmd ci
  if errorlevel 1 (
    echo Cai phu thuoc that bai.
    pause
    exit /b 1
  )
)

echo Dang build ban web...
call npm.cmd run build
if errorlevel 1 (
  echo Build that bai. Xem thong bao o tren.
  pause
  exit /b 1
)

netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo Cong %PORT% da co ung dung dang chay. Mo %URL%
  if not defined WORKOUTSMART_NO_BROWSER start "" "%URL%"
  pause
  exit /b 0
)

echo WorkoutSmart dang chay tai %URL%
echo Nhan Ctrl+C de dung.
if not defined WORKOUTSMART_NO_BROWSER start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process '%URL%'"
call npm.cmd start

echo.
echo Server da dung.
pause
