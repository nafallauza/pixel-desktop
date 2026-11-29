# Pixel Desktop

A GNOME extension that puts [Pegboard](https://github.com/nafallauza/pegboard) on your desktop: a calm board with a big clock and the weather, tasks with due dates, today's Google Calendar agenda, a focus timer, a journal, and a cat asleep on the shelf until you click it.

![Pegboard on GNOME, light](https://raw.githubusercontent.com/nafallauza/pegboard/main/screenshots/pegboard-light.jpg)
![Pegboard on GNOME, dark](https://raw.githubusercontent.com/nafallauza/pegboard/main/screenshots/pegboard-dark.jpg)

## What it does

- **Lives on the desktop**: the board sits below every window, on all workspaces, and stays out of Alt+Tab and the overview. You can still click and type on it.
- **Follows your monitor**: it moves to the external monitor when you plug one in and back to the laptop when you unplug it. In Settings → Layar you can keep it on the laptop instead.
- **Matching wallpaper**: other monitors get a plain board-colored wallpaper, light or dark with GNOME.
- **Follows GNOME light/dark mode** live.
- **Google Calendar without a server**: a small Apps Script on your own Google account. Setup steps are in Pegboard's [PANDUAN](https://github.com/nafallauza/pegboard/blob/main/PANDUAN.md).

The interface is in Indonesian. It uses about 270 MB of RAM.

## Requirements

- GNOME Shell 50 on Wayland (tested on Fedora 44)
- `gjs`, GTK 4 and WebKitGTK 6 (`webkitgtk6.0` on Fedora)

## Install

```bash
git clone --recursive https://github.com/nafallauza/pixel-desktop.git
cd pixel-desktop
./install.sh
```

Log out and back in. To turn it off: `gnome-extensions disable pixel-desktop@nafallauza`. The installer also sets your wallpaper to the board pattern; change it back in Settings → Appearance.

Tasks, journal and settings stay on your computer in `~/.local/share/pixel-desktop/`.

## How it works

The GNOME Shell extension (`extension.js`) starts `app/web.js` as a Wayland client, marks its window as the desktop and keeps it sized to the chosen monitor's work area. `app/web.js` is a small GJS + GTK 4 app that shows `pegboard/` (a git submodule) in a WebKit view with its own storage folder. Pegboard's settings send the monitor choice back to it, and the extension picks that up from `data.json`.

```
pixel-desktop@nafallauza/
  extension.js   window placement, monitor following
  monitor.js     which monitor to use
  app/           web.js (WebKit view), store.js (data.json)
  backgrounds/   board wallpaper for other monitors
  pegboard/      Pegboard wallpaper (submodule)
tests/           node test for monitor.js
```

Run the tests with `node tests/monitor.test.mjs`.

## License

Free to use, modify and share, but not to sell: [PolyForm Noncommercial 1.0.0](LICENSE).

Made by [nafallauza](https://github.com/nafallauza). Pegboard also runs on Windows through Lively Wallpaper and in any browser: see its [repo](https://github.com/nafallauza/pegboard).
