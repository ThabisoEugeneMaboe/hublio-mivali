@echo off
title Mine Connect
cd /d "%~dp0"
echo.
echo  Mine Connect
echo  http://localhost:3100
echo.
node api\server.js
echo.
pause
