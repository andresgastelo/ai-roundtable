@echo off
rem omniAI installer for Windows. Uses only signed programs (winget, curl, msiexec, Node.js), so it works with Smart App Control on.
title omniAI installer
setlocal
echo.
echo   omniAI installer: installs omniAI and the programs it works with (Node.js, Git, GitHub, and the
echo   official apps of Claude, ChatGPT, Antigravity and Muse), makes a desktop shortcut, and starts it.
echo   It can take 5 to 10 minutes. Say Yes each time Windows asks.
echo.
call :find
if defined NODE goto app
echo   Installing Node.js 18 or newer...
where winget >nul 2>nul
if errorlevel 1 goto msi
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
call :find
if defined NODE goto app
:msi
rem No winget here, or it did not work: the official signed package from nodejs.org.
echo   Getting Node.js from nodejs.org...
set "ARCH=x64"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ARCH=arm64"
set "MSI="
for /f "tokens=2" %%f in ('curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt ^| findstr /c:"-%ARCH%.msi"') do set "MSI=%%f"
if not defined MSI goto nonode
curl -fSL "https://nodejs.org/dist/latest-v24.x/%MSI%" -o "%TEMP%\%MSI%"
if errorlevel 1 goto nonode
msiexec /i "%TEMP%\%MSI%" /passive /norestart
del "%TEMP%\%MSI%" >nul 2>nul
call :find
if defined NODE goto app
:nonode
echo.
echo   Could not get Node.js 18 or newer automatically. Install the LTS version from https://nodejs.org and run this again.
pause
exit /b 1

:app
curl -fsSL https://raw.githubusercontent.com/andresgastelo/ai-roundtable/main/install/install.js -o "%TEMP%\omniai-install.js"
if errorlevel 1 (
  echo   Could not download the installer. Check your internet connection and try again.
  pause
  exit /b 1
)
"%NODE%" "%TEMP%\omniai-install.js"
if errorlevel 1 (
  pause
  exit /b 1
)
exit /b 0

rem Sets NODE to a Node.js that is new enough, if there is one.
:find
set "NODE="
node -e "process.exit(+process.versions.node.split('.')[0]<18?1:0)" >nul 2>nul
if not errorlevel 1 set "NODE=node"
if defined NODE exit /b 0
if not exist "%ProgramFiles%\nodejs\node.exe" exit /b 0
"%ProgramFiles%\nodejs\node.exe" -e "process.exit(+process.versions.node.split('.')[0]<18?1:0)" >nul 2>nul
if not errorlevel 1 set "NODE=%ProgramFiles%\nodejs\node.exe"
exit /b 0
