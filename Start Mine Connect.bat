@echo off
title Mine Connect
cd /d "%~dp0mine-connect"
echo.
echo  Mine Connect  (standalone)
echo  http://localhost:3100
echo.
node api\server.js
echo.
pause
