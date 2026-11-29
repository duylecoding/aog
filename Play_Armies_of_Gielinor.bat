@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0dist\index.html" (
  echo Building Armies of Gielinor...
  call npm run build
)
node "%~dp0tools\serve.js"
endlocal
