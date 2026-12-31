@echo off
rem omniAI installer for Windows. Uses only signed programs (winget, curl, Node.js), so it works with Smart App Control on.
title omniAI installer
setlocal
echo.
echo   omniAI installer: installs Node.js if needed, then omniAI, a desktop shortcut, and starts it.
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo   Node.js is needed. Installing it with winget ^(say Yes if Windows asks^)...
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
)
set "NODE=node"
where node >nul 2>nul
if errorlevel 1 set "NODE=%ProgramFiles%\nodejs\node.exe"
rem omniAI needs Node.js 18 or newer: upgrade an older one.
"%NODE%" -e "process.exit(+process.versions.node.split('.')[0]<18?1:0)" >nul 2>nul
if errorlevel 1 (
  echo   Your Node.js is too old for omniAI. Updating it with winget ^(say Yes if Windows asks^)...
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  set "NODE=%ProgramFiles%\nodejs\node.exe"
)
"%NODE%" -e "process.exit(+process.versions.node.split('.')[0]<18?1:0)" >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Could not get Node.js 18 or newer automatically. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
if not exist "%NODE%" if "%NODE%" NEQ "node" (
  echo.
  echo   Could not install Node.js automatically. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
curl -fsSL https://raw.githubusercontent.com/andresgastelo/ai-roundtable/main/install/install.js -o "%TEMP%\omniai-install.js"
if errorlevel 1 (
  echo   Could not download the installer. Check your internet connection and try again.
  pause
  exit /b 1
)
"%NODE%" "%TEMP%\omniai-install.js"
if errorlevel 1 pause
