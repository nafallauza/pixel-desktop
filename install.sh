#!/usr/bin/env bash
# Links the extension into GNOME Shell, sets the matching board wallpaper (seen on other monitors) and turns it on for the next login.
set -euo pipefail
uuid=pixel-desktop@nafallauza
src="$(cd "$(dirname "$0")" && pwd)/$uuid"
# Pegboard ships as a git submodule (a plain download has no git, so check the folder instead)
git -C "$(dirname "$src")" submodule update --init --quiet 2>/dev/null || true
[ -f "$src/pegboard/index.html" ] || { echo "Folder pegboard kosong. Clone ulang dengan: git clone --recursive https://github.com/nafallauza/pixel-desktop.git"; exit 1; }
dest="$HOME/.local/share/gnome-shell/extensions/$uuid"

mkdir -p "$(dirname "$dest")"
ln -sfn "$src" "$dest"

bg=org.gnome.desktop.background
gsettings set $bg picture-uri "file://$src/backgrounds/board-light.svg"
gsettings set $bg picture-uri-dark "file://$src/backgrounds/board-dark.svg"
gsettings set $bg picture-options wallpaper

cur=$(gsettings get org.gnome.shell enabled-extensions)
case "$cur" in
  *"'$uuid'"*) ;;
  "@as []") gsettings set org.gnome.shell enabled-extensions "['$uuid']" ;;
  *) gsettings set org.gnome.shell enabled-extensions "${cur%]}, '$uuid']" ;;
esac

echo "Terpasang. Logout lalu login lagi supaya GNOME memuat Pixel Desktop."
echo "Matikan: gnome-extensions disable $uuid"
