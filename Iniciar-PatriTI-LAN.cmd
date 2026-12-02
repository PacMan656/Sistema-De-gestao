@echo off
cd /d "%~dp0"
call npm.cmd run lan:start
if errorlevel 1 pause
