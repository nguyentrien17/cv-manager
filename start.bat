@echo off
chcp 65001 >nul
title Quản lý CV
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Máy chưa có Node.js.
  echo Hãy tải bản LTS ở https://nodejs.org, cài xong thì mở lại start.bat.
  echo.
  pause
  exit /b 1
)
node "%~dp0scripts\start.mjs" --open
if %errorlevel% neq 0 (
  pause
  exit /b 1
)
