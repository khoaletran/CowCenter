@echo off
cd /d "%~dp0"
if not exist node_modules\three call npm.cmd ci
if not exist node_modules\three (pause & exit /b 1)
set HOST=127.0.0.1
set PORT=3457
start "" http://127.0.0.1:3457/
node server.mjs
pause
