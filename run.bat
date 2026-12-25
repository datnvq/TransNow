@echo off
chcp 65001 >nul
title TransNow
cd /d "%~dp0"
set PY=.venv\Scripts\python.exe

if not exist "%PY%" (
  python -c "import sys; sys.exit(sys.version_info < (3, 12))" >nul 2>&1
  if errorlevel 1 (
    echo Không tìm thấy Python 3.12 trở lên.
    echo Cài bằng lệnh: winget install Python.Python.3.13
    goto stop
  )
  echo Lần đầu: tải về, chiếm khoảng 300 MB thư viện, 500 MB giọng đọc và 6,3 GB phần nghe, dịch nếu có card NVIDIA.
  python -m venv .venv
  if errorlevel 1 goto failed
)

fc /b requirements.txt .venv\installed.txt >nul 2>&1
if errorlevel 1 (
  echo Đang cài thư viện...
  "%PY%" -m pip install --quiet --disable-pip-version-check -r requirements.txt
  if errorlevel 1 goto failed
  copy /y requirements.txt .venv\installed.txt >nul
)

"%PY%" -m server.install
if errorlevel 2 goto stop

if "%~1"=="cai-dat" "%PY%" -m server.guide

start "" .venv\Scripts\pythonw.exe -m server.desktop
exit /b 0

:failed
echo Cài đặt bị lỗi. Kiểm tra mạng rồi mở lại file này.
:stop
echo.
pause
exit /b 1
