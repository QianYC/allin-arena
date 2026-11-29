@echo off
rem Start All-in Arena in the background (if not running) and open the table in the browser.
rem Uses the bundled runtime\node.exe of a release package if present, else Node.js from PATH.
cd /d "%~dp0"
set "NODE=node"
if exist "%~dp0runtime\node.exe" set "NODE=%~dp0runtime\node.exe"
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3095/state -TimeoutSec 2 | Out-Null } catch { Start-Process -WindowStyle Hidden -FilePath '%NODE%' -ArgumentList 'src/server.js' -WorkingDirectory '%~dp0'; Start-Sleep 2 }"
start "" http://127.0.0.1:3095
