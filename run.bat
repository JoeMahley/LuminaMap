@echo off
title LuminaMap Studio Server
cd /d "%~dp0"

where python >nul 2>nul
if %errorlevel%==0 (
    python server.py
    goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 server.py
    goto :eof
)

where node >nul 2>nul
if %errorlevel%==0 (
    echo Python not found; launching via Node static server on http://127.0.0.1:8765 ...
    start "" "http://127.0.0.1:8765/index.html"
    npx --yes http-server -a 127.0.0.1 -p 8765 -c-1
    goto :eof
)

echo Error: Neither Python 3 nor Node.js was found in PATH.
echo Please install Python 3 (python.org) to launch LuminaMap locally.
pause
