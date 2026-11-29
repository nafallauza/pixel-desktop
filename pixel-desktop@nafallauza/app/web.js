// Shows the Pegboard wallpaper (../pegboard/index.html) in a WebKit view; the extension turns the window into the desktop.
// PD_WINDOWED=1 runs it as a normal window.
import Gtk from 'gi://Gtk?version=4.0';
import WebKit from 'gi://WebKit?version=6.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { store, flush } from './store.js';
import System from 'system';

// A static board doesn't need the GPU renderers, which load the driver (+100 MB or more).
GLib.setenv('GSK_RENDERER', 'cairo', false);
const page = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_child('pegboard').get_child('index.html');
const sub = dir => GLib.build_filenamev([dir, 'pixel-desktop', 'pegboard']);

const app = new Gtk.Application({ application_id: 'io.github.nafallauza.PixelDesktop.Pegboard', flags: Gio.ApplicationFlags.NON_UNIQUE });
app.connect('activate', () => {
  // the page's to-do and journal live in localStorage, so it needs a persistent data folder
  const session = new WebKit.NetworkSession({ data_directory: sub(GLib.get_user_data_dir()), cache_directory: sub(GLib.get_user_cache_dir()) });
  const content = new WebKit.UserContentManager();
  // Pegboard's settings show a monitor choice here and post {monitor}; the extension watches data.json and moves the board.
  const monitor = () => store.get('settings', {}).monitor === 'laptop' ? 'laptop' : 'auto';
  content.add_script(new WebKit.UserScript(`window.pdMonitor = '${monitor()}';`, WebKit.UserContentInjectedFrames.TOP_FRAME, WebKit.UserScriptInjectionTime.START, null, null));
  content.register_script_message_handler('pd', null);
  content.connect('script-message-received::pd', (_m, value) => {
    let msg = {};
    try { msg = JSON.parse(value.to_json(0)); } catch { /* not ours */ }
    if (!['auto', 'laptop'].includes(msg?.monitor)) return;
    store.set('settings', { ...store.get('settings', {}), monitor: msg.monitor });
    flush();
  });
  const web = new WebKit.WebView({ network_session: session, user_content_manager: content });
  // the page fetches weather and the calendar bridge from a file:// origin
  Object.assign(web.get_settings(), {
    allow_file_access_from_file_urls: true, allow_universal_access_from_file_urls: true,
    hardware_acceleration_policy: WebKit.HardwareAccelerationPolicy.NEVER,
  });
  web.get_context().set_cache_model(WebKit.CacheModel.DOCUMENT_VIEWER);

  const win = new Gtk.ApplicationWindow({
    application: app, title: 'Pegboard', child: web,
    decorated: !!GLib.getenv('PD_WINDOWED'), default_width: 1366, default_height: 768,
  });
  const [sw, sh] = (GLib.getenv('PD_SIZE') ?? '').split('x').map(Number);
  if (sw && sh) win.set_default_size(sw, sh);

  // The page follows prefers-color-scheme, which WebKit takes from GTK; mirror GNOME's light/dark setting live.
  const iface = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
  const applyTheme = () => {
    Gtk.Settings.get_default().gtk_application_prefer_dark_theme = (GLib.getenv('PD_THEME') || iface.get_string('color-scheme')).endsWith('dark');
  };
  iface.connect('changed::color-scheme', applyTheme);
  applyTheme();

  web.load_uri(page.get_uri());
  win.present();

  // PD_SNAPSHOT=file.png saves the page after a few seconds and quits (used for testing).
  const shot = GLib.getenv('PD_SNAPSHOT');
  if (shot) {
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, Number(GLib.getenv('PD_SNAPSHOT_MS') || 4000), () => {
      web.get_snapshot(WebKit.SnapshotRegion.VISIBLE, WebKit.SnapshotOptions.NONE, null, (_w, res) => {
        try { web.get_snapshot_finish(res).save_to_png(shot); } catch (e) { printerr(e); }
        app.quit();
      });
      return GLib.SOURCE_REMOVE;
    });
  }
});
app.connect('shutdown', () => { flush(); System.exit(0); });
app.run([]);
