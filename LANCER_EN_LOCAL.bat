@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est absent.
  echo Ce fichier est seulement necessaire pour tester le jeu avant GitHub.
  echo La construction officielle peut etre faite entierement sur GitHub.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo npm est absent. Reinstalle Node.js LTS en gardant npm coche.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installation des dependances...
  call npm ci
  if errorlevel 1 goto :error
)
call npm start
exit /b %errorlevel%

:error
echo.
echo Le lancement local a echoue. Utilise le guide GitHub pour construire l'application.
pause
exit /b 1
