@echo off
cd /d %~dp0
echo Installing Second Take dependencies. This can download a few hundred MB - that is normal.
call npm install
echo.
echo Done. Next: double-click 2-ISI-API-KEY.bat
pause
