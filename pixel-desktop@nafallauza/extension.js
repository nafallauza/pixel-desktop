// Launches app/main.js (pixel room) or app/web.js (Pegboard) as a Wayland client we own, then turns its window into the desktop layer:
// below every window, on all workspaces, hidden from Alt+Tab / overview, sized to the chosen monitor's work area.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { pickMonitor } from './monitor.js';

const DATA_DIR = GLib.build_filenamev([GLib.get_user_data_dir(), 'pixel-desktop']);

export default class PixelDesktopExtension extends Extension {
  enable() {
    this._restarts = 0;
    this._ids = [
      global.display.connect('window-created', (_d, win) => this._claim(win)),
      global.display.connect('workareas-changed', () => this._place()),
    ];
    this._monitorsId = Main.layoutManager.connect('monitors-changed', () => this._place());
    // The app saves the monitor choice in data.json (written atomically, so watch the folder for the rename).
    GLib.mkdir_with_parents(DATA_DIR, 0o700);
    this._dirMon = Gio.File.new_for_path(DATA_DIR).monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
    this._dirMon.connect('changed', (_m, file, other) => {
      if ([file, other].some(f => f?.get_basename() === 'data.json') && this._readChoice()) this._place();
    });
    this._readChoice();
    this._spawn();
  }

  disable() {
    this._ids.forEach(id => global.display.disconnect(id));
    this._ids = [];
    Main.layoutManager.disconnect(this._monitorsId);
    this._dirMon.cancel();
    this._dirMon = null;
    if (this._retryId) GLib.source_remove(this._retryId);
    if (this._settleId) GLib.source_remove(this._settleId);
    this._retryId = this._settleId = 0;
    const client = this._client;
    this._client = null;
    this._window = null;
    client?.get_subprocess()?.force_exit();
  }

  _spawn() {
    const pegboard = this._view === 'pegboard' && GLib.file_test(`${this.path}/pegboard/index.html`, GLib.FileTest.EXISTS);
    const launcher = new Gio.SubprocessLauncher({ flags: Gio.SubprocessFlags.NONE });
    const client = Meta.WaylandClient.new_subprocess(global.context, launcher, ['gjs', '-m', `${this.path}/app/${pegboard ? 'web' : 'main'}.js`]);
    this._client = client;
    client.get_subprocess().wait_async(null, () => {
      if (this._client !== client) return; // disabled meanwhile
      this._client = null;
      this._window = null;
      // a view switch kills the app on purpose: start the other one right away
      const switching = this._switching;
      this._switching = false;
      if (!switching && ++this._restarts > 5) {
        console.error('pixel-desktop: app keeps exiting, giving up');
        return;
      }
      this._retryId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, switching ? 0 : 3000, () => {
        this._retryId = 0;
        this._spawn();
        return GLib.SOURCE_REMOVE;
      });
    });
  }

  _claim(win) {
    // only the room itself; the app's popups (date picker, dropdowns) keep their own size and place
    if (!this._client?.owns_window(win) || win.get_window_type() !== Meta.WindowType.NORMAL || win.get_transient_for()) return;
    this._window = win;
    win.set_type(Meta.WindowType.DESKTOP);
    win.hide_from_window_list();
    win.stick();
    for (const sig of ['shown', 'position-changed', 'size-changed']) win.connect(sig, () => this._place());
    win.connect('unmanaged', () => { if (this._window === win) this._window = null; });
    this._place();
  }

  // Reads the monitor and view choices; swaps the app when the view changed. True when the monitor choice changed.
  _readChoice() {
    let settings = {};
    try {
      const [, bytes] = GLib.file_get_contents(GLib.build_filenamev([DATA_DIR, 'data.json']));
      settings = JSON.parse(new TextDecoder().decode(bytes)).settings ?? {};
    } catch { /* no data yet */ }
    const view = settings.view === 'pegboard' ? 'pegboard' : 'pixel';
    if (this._view && view !== this._view && this._client) {
      this._switching = true;
      this._restarts = 0;
      this._client.get_subprocess()?.force_exit();
    }
    this._view = view;
    const choice = settings.monitor || 'auto';
    const changed = choice !== this._choice;
    this._choice = choice;
    return changed;
  }

  _monitorIndex() {
    const mm = global.backend.get_monitor_manager();
    const monitors = mm.get_monitors().filter(m => m.is_active()).map(m => {
      const index = mm.get_monitor_for_connector(m.get_connector());
      const g = global.display.get_monitor_geometry(index);
      return { index, builtin: m.is_builtin(), width: g.width, height: g.height };
    }).filter(m => m.index >= 0);
    return pickMonitor(monitors, this._choice, Main.layoutManager.primaryIndex);
  }

  _place() {
    const win = this._window;
    if (!win) return;
    const wa = global.workspace_manager.get_active_workspace().get_work_area_for_monitor(this._monitorIndex());
    const r = win.get_frame_rect();
    if (r.x === wa.x && r.y === wa.y && r.width === wa.width && r.height === wa.height) { this._tries = 0; return; }
    win.move_resize_frame(false, wa.x, wa.y, wa.width, wa.height);
    // Moving to another monitor can keep the old monitor's height (1040 under the top bar → a gap on a 1080 laptop).
    // Check again shortly, up to 5 times in a row, until the size sticks.
    if (this._settleId || (this._tries ?? 0) >= 5) return;
    this._settleId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 700, () => {
      this._settleId = 0;
      this._tries = (this._tries ?? 0) + 1;
      this._place();
      return GLib.SOURCE_REMOVE;
    });
  }
}
