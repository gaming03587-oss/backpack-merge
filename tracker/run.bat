@echo off
title Backpack Merge Tracker
cd /d "%~dp0"
python server.py %*
if errorlevel 1 pause
