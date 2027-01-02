#!/data/data/com.termux/files/usr/bin/bash
# URHCFocus : preparation des videos depuis un telephone Android, dans l'application Termux.
# Commande : curl -L https://urhcfocus.vercel.app/outil-telephone.sh | bash
set -e
R="$HOME/urhcfocus"; mkdir -p "$R"; cd "$R"
command -v pkg >/dev/null && pkg update -y && pkg install -y nodejs python ffmpeg curl
python -m pip install -U yt-dlp yt-dlp-ejs
curl -L --fail -s -o outil-videos.mjs https://urhcfocus.vercel.app/outil-videos.mjs
node outil-videos.mjs connexion < /dev/tty
command -v termux-wake-lock >/dev/null && termux-wake-lock
echo "C'est fait. Laissez Termux ouvert : les videos demandees se preparent."
exec node outil-videos.mjs < /dev/tty
