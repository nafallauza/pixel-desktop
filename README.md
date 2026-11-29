# Pixel Desktop

A GNOME extension that puts a calm, minimal board on your desktop: a big clock with the weather, tasks with due dates, today's agenda from Google Calendar, a focus timer, a journal, and a cat asleep on the shelf until you click it. It's the GNOME version of [Pegboard](https://github.com/nafallauza/pegboard), drawn natively with GTK instead of a browser.

![Pixel Desktop, light](screenshots/pegboard-gnome-light.jpg)
![Pixel Desktop, dark](screenshots/pegboard-gnome-dark.jpg)

## What it does

- **Tasks with deadlines**: synced with Google Tasks through GNOME Online Accounts, or kept locally. Pick which Google lists to show in Settings.
- **Calendar**: month view with Indonesian public holidays, plus the selected day's agenda from your Google calendars.
- **Clock and weather**: from Open-Meteo, so no API key is needed.
- **Focus timer and journal**: 25/5 minute Pomodoro, and a journal with a question for each day.
- **Lives on the desktop**: below every window, on all workspaces, out of Alt+Tab and the overview. You can still click and type on it.
- **Follows your monitor**: moves to the external monitor when you plug one in and back to the laptop when you unplug it, or stays on the laptop (Settings → Layar). Other monitors get a plain board-colored wallpaper.
- **Follows GNOME light/dark mode**, with your own accent color.
- **Light**: nothing animates on its own, so it idles at about 0.1% CPU. About 140 MB of RAM right after login with Google connected (half of the earlier WebKit version), less without it.

The interface is in Indonesian.

## Requirements

- GNOME Shell 50 on Wayland (tested on Fedora 44)
- `gjs` and GTK 4 (installed with GNOME)
- Optional: a Google account in **Settings → Online Accounts** for Tasks and Calendar

## Install

```bash
git clone https://github.com/nafallauza/pixel-desktop.git
cd pixel-desktop
./install.sh
```

Log out and back in. To turn it off: `gnome-extensions disable pixel-desktop@nafallauza`. The installer also sets your wallpaper to the board pattern; change it back in Settings → Appearance.

Your data stays in `~/.local/share/pixel-desktop/data.json`. Google data is read through evolution-data-server, so the app never sees your password.

## How it works

The GNOME Shell extension (`extension.js`) starts the app as a Wayland client, marks its window as the desktop and keeps it sized to the chosen monitor's work area. The app (`app/`) is GJS + GTK 4 with the Cairo renderer: the pegboard, shelf and cat are drawn with Cairo, the cards are regular GTK widgets placed by percentage of the screen, and the CSS is generated so text scales with the screen like the web version.

```
pixel-desktop@nafallauza/
  extension.js   window placement, monitor following
  monitor.js     which monitor to use
  app/           main.js (window, layout), todo.js, cal.js, sheets.js (journal, settings),
                 draw.js (Cairo), style.js (CSS), google.js (EDS), store.js (data.json)
  backgrounds/   board wallpaper for other monitors
tests/           node tests for the pure logic
```

Run the tests with `for t in tests/*.test.mjs; do node "$t"; done`.

## License

Free to use, modify and share, but not to sell: [PolyForm Noncommercial 1.0.0](LICENSE).

Made by [nafallauza](https://github.com/nafallauza). For Windows (Lively Wallpaper) or a browser, use [Pegboard](https://github.com/nafallauza/pegboard).
