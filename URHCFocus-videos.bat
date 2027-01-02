@echo off
setlocal
title URHCFocus - installation de la preparation des videos
set "R=%LOCALAPPDATA%\URHCFocus"
set "D=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\URHCFocus-videos.cmd"
set "ICI=%~dp0"
if not exist "%R%\outils" mkdir "%R%\outils"
cd /d "%R%"
set "PATH=%R%\outils;%PATH%"
echo.
echo   URHCFocus : preparation des videos
echo.
if not exist "%D%" goto installer
echo   L'outil est deja installe sur ce PC.
echo   1 = mettre a jour et relancer
echo   2 = retirer du demarrage de ce PC
echo.
choice /c 12 /n /m "  Votre choix : "
if errorlevel 2 goto retirer

:installer
if exist "%ICI%outil-videos.mjs" copy /y "%ICI%outil-videos.mjs" "%R%\outil-videos.mjs" >nul
if not exist "%ICI%outil-videos.mjs" curl -L --fail --retry 5 -s -o "%R%\outil-videos.mjs" https://urhcfocus.vercel.app/outil-videos.mjs
if not exist "%R%\outil-videos.mjs" goto rate

if exist outils\yt-dlp.exe goto deno
echo   Installation 1 sur 3...
curl -L --fail --retry 5 -o outils\yt-dlp.tmp https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe
if errorlevel 1 goto rate
move /y outils\yt-dlp.tmp outils\yt-dlp.exe >nul

:deno
if exist outils\deno.exe goto ffmpeg
echo   Installation 2 sur 3...
curl -L --fail --retry 5 -o outils\deno.zip https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip
if errorlevel 1 goto rate
tar -xf outils\deno.zip -C outils
if errorlevel 1 goto rate
del outils\deno.zip

:ffmpeg
if exist outils\ffprobe.exe goto connexion
echo   Installation 3 sur 3, la plus longue...
curl -L --fail --retry 5 -o outils\ffmpeg.zip https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl-shared.zip
if errorlevel 1 goto rate
tar -xf outils\ffmpeg.zip -C outils --strip-components=2 "*/bin/*"
if errorlevel 1 goto rate
del outils\ffmpeg.zip

:connexion
deno.exe run -A --no-lock --no-config outil-videos.mjs connexion
if errorlevel 1 goto rate

> travail.cmd echo @echo off
>>travail.cmd echo title URHCFocus - videos en preparation, laissez cette fenetre reduite
>>travail.cmd echo cd /d "%%LOCALAPPDATA%%\URHCFocus"
>>travail.cmd echo set "PATH=%%LOCALAPPDATA%%\URHCFocus\outils;%%PATH%%"
>>travail.cmd echo yt-dlp.exe -U ^>nul 2^>nul
>>travail.cmd echo curl -L --fail -s -o nouveau.mjs https://urhcfocus.vercel.app/outil-videos.mjs ^&^& move /y nouveau.mjs outil-videos.mjs ^>nul
>>travail.cmd echo deno.exe run -A --no-lock --no-config outil-videos.mjs
>>travail.cmd echo pause
> "%D%" echo @start "URHCFocus" /min "%%LOCALAPPDATA%%\URHCFocus\travail.cmd"
start "URHCFocus" /min "%R%\travail.cmd"
echo.
echo   C'est fait. L'outil travaille dans la fenetre reduite, en bas de l'ecran.
echo   Il se relance tout seul chaque fois que vous allumez ce PC.
echo   Vous pouvez fermer cette fenetre-ci.
echo.
pause
exit /b

:retirer
del "%D%"
echo.
echo   Retire du demarrage. Fermez aussi la fenetre reduite "URHCFocus" si elle est ouverte.
echo.
pause
exit /b

:rate
echo.
echo   L'installation n'a pas abouti. Verifiez la connexion, puis recommencez.
echo.
pause
