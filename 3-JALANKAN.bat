@echo off
cd /d %~dp0
if not exist .env copy .env.example .env >nul
echo Starting Second Take at http://localhost:4173
echo Keep this window open while practising. Stop with Ctrl+C.
start "" http://localhost:4173
call npm start
pause
