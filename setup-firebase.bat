@echo off
title Blacklist Gallery – Firebase Setup
color 0F

:: Refresh PATH so node is available
set "PATH=%PATH%;C:\Program Files\nodejs;C:\Users\%USERNAME%\AppData\Roaming\npm"

echo.
echo Checking Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js not found. Please restart your computer first.
    pause
    exit /b 1
)

echo Starting Firebase setup...
echo.
node "%~dp0setup-firebase.js"

if errorlevel 1 (
    echo.
    echo Setup failed. Please try again or contact support.
    pause
)
