@echo off
setlocal
title URHCFocus - installation
set "URHC_ENTREE="
set "R=%LOCALAPPDATA%\URHCFocus"
set "D=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\URHCFocus-videos.cmd"
if not exist "%R%\outils" mkdir "%R%\outils"
cd /d "%R%"
set "PATH=%R%\outils;%PATH%"
echo.
echo   URHCFocus : preparation des videos
echo   Laissez cette fenetre ouverte jusqu'au message TOUT MARCHE.
echo.
call :prendre https://urhcfocus.vercel.app/outil-videos.mjs nouveau.mjs
if exist nouveau.mjs move /y nouveau.mjs outil-videos.mjs >nul
if not exist outil-videos.mjs goto rate

echo   Etape 1 sur 4 (24 Mo)
if exist outils\yt-dlp.exe goto deno
call :prendre https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe outils\yt-dlp.tmp
if not exist outils\yt-dlp.tmp goto rate
move /y outils\yt-dlp.tmp outils\yt-dlp.exe >nul

:deno
echo   Etape 2 sur 4 (45 Mo)
if exist outils\deno.exe goto ffmpeg
call :prendre https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip deno.zip
if not exist deno.zip goto rate
call :ouvrir deno.zip
if not exist outils\deno.exe goto rate

:ffmpeg
echo   Etape 3 sur 4 (95 Mo)
if exist outils\ffprobe.exe goto essai
call :prendre https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl-shared.zip ffmpeg.zip
if not exist ffmpeg.zip goto rate
call :ouvrir ffmpeg.zip
if not exist outils\ffprobe.exe goto rate

:essai
echo   Etape 4 sur 4
deno.exe run -A --no-lock --no-config outil-videos.mjs installer
if errorlevel 1 goto rate
set "URHC_ENTREE="

> travail.cmd echo @echo off
>>travail.cmd echo title URHCFocus - videos en preparation, laissez cette fenetre reduite
>>travail.cmd echo cd /d "%%LOCALAPPDATA%%\URHCFocus"
>>travail.cmd echo set "PATH=%%LOCALAPPDATA%%\URHCFocus\outils;%%PATH%%"
>>travail.cmd echo :debut
>>travail.cmd echo yt-dlp.exe -U ^>nul 2^>nul
>>travail.cmd echo curl -L --fail -s -o nouveau.mjs https://urhcfocus.vercel.app/outil-videos.mjs ^&^& move /y nouveau.mjs outil-videos.mjs ^>nul
>>travail.cmd echo deno.exe run -A --no-lock --no-config outil-videos.mjs
>>travail.cmd echo if errorlevel 3 exit
>>travail.cmd echo if errorlevel 2 pause
>>travail.cmd echo ping -n 61 127.0.0.1 ^>nul
>>travail.cmd echo goto debut
> "%D%" echo @start "URHCFocus" /min "%%LOCALAPPDATA%%\URHCFocus\travail.cmd"
start "URHCFocus" /min "%R%\travail.cmd"
echo.
echo   Le programme continue seul dans la petite fenetre reduite, en bas de l'ecran.
echo   Il reprend tout seul chaque fois que vous allumez ce PC.
echo   Vous pouvez fermer cette fenetre-ci.
echo.
del "%~f0" & pause & exit

:prendre
if exist "%~2" del "%~2"
curl -L --fail --retry 5 --connect-timeout 30 -# -o "%~2" "%~1"
if not errorlevel 1 if exist "%~2" exit /b 0
if exist "%~2" del "%~2"
echo   Deuxieme essai, patientez...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; try { Invoke-WebRequest -UseBasicParsing -Uri '%~1' -OutFile '%~2' } catch { Remove-Item '%~2' -ErrorAction SilentlyContinue }"
exit /b 0

:ouvrir
if exist sac rmdir /s /q sac
mkdir sac
tar -xf "%~1" -C sac
if errorlevel 1 powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Force '%~1' sac"
for /r sac %%F in (*.exe *.dll) do move /y "%%F" outils\ >nul
rmdir /s /q sac
del "%~1"
exit /b 0

:rate
echo.
echo   L'installation s'est arretee avant la fin.
echo   Verifiez la connexion internet, puis ouvrez de nouveau ce fichier : il reprend ou il s'est arrete.
echo   Si cela recommence, prenez cette fenetre en photo.
echo.
pause
