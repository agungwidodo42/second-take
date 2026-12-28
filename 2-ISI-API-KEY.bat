@echo off
cd /d %~dp0
if not exist .env copy .env.example .env >nul
echo Notepad will open. Replace ISI_API_KEY_DISINI with your Presage API key.
echo Never send the API key to chat or commit it. Save with Ctrl+S, then close Notepad.
notepad .env
echo Done. Next: double-click 3-JALANKAN.bat
pause
