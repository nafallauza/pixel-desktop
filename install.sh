#!/usr/bin/env bash
# Installs the pixel fonts, links the extension into GNOME Shell and turns it on for the next login.
set -euo pipefail
uuid=pixel-desktop@nafallauza
src="$(cd "$(dirname "$0")" && pwd)/$uuid"
# The Pegboard view ships as a git submodule; without it only the pixel room is offered.
git -C "$(dirname "$src")" submodule update --init --quiet 2>/dev/null || echo "Folder pegboard tidak ada: tampilan Pegboard tidak tersedia."
dest="$HOME/.local/share/gnome-shell/extensions/$uuid"

mkdir -p "$HOME/.local/share/fonts/pixel-desktop"
cp "$src"/app/fonts/*.ttf "$HOME/.local/share/fonts/pixel-desktop/"
fc-cache -f "$HOME/.local/share/fonts/pixel-desktop" >/dev/null

mkdir -p "$(dirname "$dest")"
ln -sfn "$src" "$dest"

cur=$(gsettings get org.gnome.shell enabled-extensions)
case "$cur" in
  *"'$uuid'"*) ;;
  "@as []") gsettings set org.gnome.shell enabled-extensions "['$uuid']" ;;
  *) gsettings set org.gnome.shell enabled-extensions "${cur%]}, '$uuid']" ;;
esac

echo "Terpasang. Logout lalu login lagi supaya GNOME memuat Pixel Desktop."
echo "Matikan: gnome-extensions disable $uuid"
