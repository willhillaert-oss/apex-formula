@echo off
setlocal
set "DOCTOR_DIR=%~dp0"
set "GAME_DIR=%~dp0.."
if not "%~1"=="" set "GAME_DIR=%~1"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est requis pour analyser les fichiers du jeu.
  echo Le module de diagnostic dans le jeu reste utilisable sans cette analyse statique.
  pause
  exit /b 1
)

echo Analyse de : %GAME_DIR%
node "%DOCTOR_DIR%bin\analyze.mjs" "%GAME_DIR%" --output "%GAME_DIR%\game-doctor-static-report.json" --sarif "%GAME_DIR%\game-doctor-static-report.sarif" --junit "%GAME_DIR%\game-doctor-static-report.xml"
set "RESULT=%ERRORLEVEL%"
echo.
if "%RESULT%"=="0" (
  echo Analyse terminee. Rapports JSON, SARIF et JUnit crees dans %GAME_DIR%.
) else (
  echo Analyse terminee avec des problemes importants. Consulte le rapport JSON.
)
pause
exit /b %RESULT%
