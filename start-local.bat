@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ================================================
echo   X-Creator-Studio 本地创作台启动中...
echo   访问地址: http://localhost:3000
echo   数据位置: %~dp0data\x-creator.db
echo ================================================

if not exist ".env.local" (
  echo [提示] 尚未发现 .env.local，已从 .env.example 自动复制一份。
  echo [提示] 请用记事本打开 .env.local，在 DEEPSEEK_API_KEY= 后填入你的密钥再重启本脚本。
  copy .env.example .env.local >nul
)

if /I "%~1"=="--rebuild" (
  echo [强制重建] 正在重新构建本地生产环境，请稍候...
  call npm run build
) else if not exist ".next" (
  echo [首次启动] 正在构建本地生产环境，请稍候...
  call npm run build
)

echo [启动中] 正在启动本地服务，3 秒后自动打开浏览器...
start "" /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm run start
pause
