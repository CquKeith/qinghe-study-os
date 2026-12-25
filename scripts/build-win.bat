@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ============================================================================
echo  青禾学律 · QingHe StudyOS (28 考研 · 南京大学生物学 · Win11 强自律版)
echo  Windows 11 x64 一键本地打包脚本 (Portable + NSIS + ZIP)
echo ============================================================================
echo.

cd /d "%~dp0\.."

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 20 LTS：https://nodejs.org/
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 npm，请重新安装 Node.js 20 LTS。
  pause
  exit /b 1
)

if "%ELECTRON_MIRROR%"=="" (
  set "ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/"
)
if "%ELECTRON_BUILDER_BINARIES_MIRROR%"=="" (
  set "ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/"
)

echo [1/4] 检查并安装项目依赖...
if not exist "node_modules" (
  call npm install
  if errorlevel 1 (
    echo [错误] npm install 失败，请检查网络连接后重试。
    pause
    exit /b 1
  )
) else (
  echo       已检测到 node_modules，跳过完整安装。
)

echo.
echo [2/4] 执行 TypeScript 类型检查与前端构建...
call npm run typecheck
if errorlevel 1 (
  echo [错误] TypeScript 类型检查未通过。
  pause
  exit /b 1
)

call npm run build
if errorlevel 1 (
  echo [错误] 前端 Vite 构建失败。
  pause
  exit /b 1
)

echo.
echo [3/4] 编译 Electron 主进程与预加载脚本...
call npm run build:electron
if errorlevel 1 (
  echo [错误] Electron 主进程构建失败。
  pause
  exit /b 1
)

echo.
echo [4/4] 打包 Windows 11 x64 可执行成品 (portable + nsis + zip)...
call npx electron-builder --win --x64 --config electron-builder.yml
if errorlevel 1 (
  echo [错误] electron-builder 打包失败。
  pause
  exit /b 1
)

echo.
echo ============================================================================
echo  打包完成！成品位于 release\ 目录：
echo ============================================================================
dir /b "release\*.exe" "release\*.zip" 2>nul
echo.
pause
endlocal
