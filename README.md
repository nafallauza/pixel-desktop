# Pixel Desktop

A pixel-art room that lives on your GNOME desktop. The sky outside the window follows the time of day and the weather, a cat wanders around, and the widgets you actually use sit on the wall: tasks, calendar, clock, Pomodoro and a journal.

![Pixel Desktop, light](screenshots/pixel-desktop-light.jpg)
![Pixel Desktop, dark](screenshots/pixel-desktop-dark.jpg)

## What it does

- **Tasks with deadlines**: synced with Google Tasks through GNOME Online Accounts, or kept locally. Each task has a status (not started, in progress, done) and an optional due date ("today", "tomorrow", "in 5 days").
- **Calendar**: month view with Indonesian public holidays, plus today's timed agenda from Google Calendar. You can add events from the card.
- **Clock and weather**: from Open-Meteo, so no API key is needed.
- **Pomodoro, journal and sticky notes**.
- **A living room**: the window shows morning, evening and night, rain and clouds. The cat reacts when you click it.
- **Fits your setup**: follows GNOME light/dark mode. Moves to the external monitor when you plug one in and back to the laptop when you unplug it.
- **Two looks**: the pixel room, or [Pegboard](https://github.com/nafallauza/pegboard), a calm minimal board. Switch in Settings → Tampilan desktop.
- **Light on resources**: the pixel room uses under 100 MB of RAM and pauses animation while windows cover the desktop. Pegboard runs in WebKit and uses about 270 MB.

The interface is in Indonesian.

## Requirements

- GNOME Shell 50 on Wayland (tested on Fedora 44)
- `gjs` and GTK 4 (installed with GNOME)
- Optional: a Google account in **Settings → Online Accounts** for Tasks and Calendar

## Install

```bash
git clone --recursive https://github.com/nafallauza/pixel-desktop.git
cd pixel-desktop
./install.sh
```

Log out and back in. To turn it off: `gnome-extensions disable pixel-desktop@nafallauza`.

Your data stays in `~/.local/share/pixel-desktop/data.json`. Google data is read through evolution-data-server, so the app never sees your password.

## How it works

The GNOME Shell extension (`extension.js`) starts the app as a Wayland client, marks its window as the desktop and keeps it sized to the chosen monitor's work area. The app (`app/`) is GJS + GTK 4: the room is drawn with Cairo at pixel scale and the widgets are regular GTK widgets on top. In Pegboard mode the extension starts `app/web.js` instead, which shows `pegboard/` (a git submodule) in a WebKit view.

```
pixel-desktop@nafallauza/
  extension.js   window placement, monitor following
  monitor.js     which monitor to use
  app/           GTK app: scene, widgets, Google (EDS), storage; web.js for Pegboard
  pegboard/      Pegboard wallpaper (submodule)
tests/           node tests for the pure logic
```

Run the tests with `for t in tests/*.test.mjs; do node "$t"; done`.

## License

Free to use, modify and share, but not to sell: [PolyForm Noncommercial 1.0.0](LICENSE). The pixel fonts Silkscreen and VT323 are under the SIL Open Font License.

Made by [nafallauza](https://github.com/nafallauza). Pegboard also runs on Windows through Lively Wallpaper: see its [repo](https://github.com/nafallauza/pegboard).
