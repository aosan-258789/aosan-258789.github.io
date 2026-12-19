@echo off
chcp 65001 >nul
node "%~dp0scripts\build-blog.mjs"
if errorlevel 1 (
  echo.
  echo [ERROR] Failed to update blog-data.js. Check that Node.js is installed.
  if not "%~1"=="--no-pause" pause
  exit /b 1
)
echo.
echo Done. Open blog.html to check, then run git push.
if not "%~1"=="--no-pause" pause
