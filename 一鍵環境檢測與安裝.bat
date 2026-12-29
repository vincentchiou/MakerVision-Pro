@echo off
chcp 65001 >nul
title MakerVision Pro - 一鍵電腦檢測與自動安裝啟動器

echo ========================================================
echo   MakerVision Pro 創客全能 GPU 檢視器
echo   一鍵電腦體檢 / 自動安裝環境 / GPU 硬體加速啟動
echo ========================================================
echo.

cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\system-check.ps1" -AutoInstall

if %ERRORLEVEL% NEQ 0 (
    echo [錯誤] 系統檢測過程發生異常，請確認 PowerShell 權限。
    pause
    exit /b 1
)

echo.
echo [啟動] 正在以 GPU 硬體加速模式啟動 MakerVision Pro...
if exist "%LOCALAPPDATA%\MakerVisionPro\node_modules\electron\dist\electron.exe" (
    start "" "%LOCALAPPDATA%\MakerVisionPro\node_modules\electron\dist\electron.exe" .
) else if exist "%LOCALAPPDATA%\MakerVisionPro\node_modules\.bin\electron.cmd" (
    call "%LOCALAPPDATA%\MakerVisionPro\node_modules\.bin\electron.cmd" .
) else (
    call npm start
)

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [警告] 應用程式啟動失敗，請檢查上方錯誤訊息。
    pause
)