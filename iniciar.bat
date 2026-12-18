@echo off
cd /d "%~dp0"
title AquaGestao
start "" http://localhost:3000/
node server.js
pause
