@echo off
chcp 65001 > nul
title La Navidad de la familia Blanco - Concurso
cd /d "%~dp0"

where node > nul 2>&1
if %errorlevel% neq 0 (
  echo [ERROR] Node.js no esta instalado o no esta en el PATH.
  pause
  exit /b 1
)

echo Iniciando servidor de La Navidad de la familia Blanco...
start "" http://localhost:3000
node server.js
pause
