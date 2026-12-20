@echo off
title Bot Discord
cd /d "%~dp0"

if not exist node_modules (
    echo Installation...
    call npm install --no-fund --no-audit
)

:start
node index.js
echo Bot arrete, relance...
timeout /t 5 /nobreak >nul
goto start
