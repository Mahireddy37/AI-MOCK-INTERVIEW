@echo off
REM AI Mock Interview — one-click launcher (Terminal 2 of 2).
REM Terminal 1 is Ollama: it usually auto-runs; if the app shows "AI offline",
REM open a separate terminal and run:  ollama serve
cd /d "%~dp0"
echo Starting AI Mock Interview on http://localhost:8000  (Ctrl+C to stop)
python server.py
pause
