// Pixel Desktop window: the cairo-drawn room with GTK widgets on top.
// The extension launches this and pins it below all windows; PD_WINDOWED=1 runs it as a normal window for testing.
import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import cairo from 'cairo';
import { createScene, W, H } from './scene.js';
import { createUI } from './ui.js';
import { flush } from './store.js';
import System from 'system';

// The cairo renderer keeps this process around 40 MB; GL/Vulkan load the GPU driver (+60–140 MB).
GLib.setenv('GSK_RENDERER', 'cairo', false);
const FPS = 12;
const here = Gio.File.new_for_uri(import.meta.url).get_parent();

const app = new Gtk.Application({ application_id: 'io.github.nafallauza.PixelDesktop', flags: Gio.ApplicationFlags.NON_UNIQUE });
app.connect('activate', () => {
  const css = new Gtk.CssProvider();
  css.load_from_file(here.get_child('style.css'));
  // above USER priority: a custom theme in ~/.config/gtk-4.0/gtk.css would otherwise restyle our buttons
  Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), css, Gtk.STYLE_PROVIDER_PRIORITY_USER + 1);

  const scene = createScene();
  let view = { s: 1, x: 0, y: 0 };
  const area = new Gtk.DrawingArea({ hexpand: true, vexpand: true });
  area.set_draw_func((_a, cr, w, h) => {
    const s = Math.max(w / W, h / H);
    view = { s, x: (w - W * s) / 2, y: (h - H * s) / 2 };
    cr.translate(view.x, view.y);
    cr.scale(s, s);
    cr.setSourceSurface(scene.surface, 0, 0);
    cr.getSource().setFilter(cairo.Filter.NEAREST);
    cr.paint();
    cr.$dispose();
  });

  const ui = createUI(scene, (x, y) => [view.x + x * view.s, view.y + y * view.s]);
  const overlay = new Gtk.Overlay({ child: area });
  [ui.fixed, ui.dock, ...ui.modals].forEach(w => overlay.add_overlay(w));
  area.connect('resize', () => GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { ui.resized(); return GLib.SOURCE_REMOVE; }));

  // Clicks on the bare room: is it the cat?
  const onRoom = (x, y) => { const t = overlay.pick(x, y, Gtk.PickFlags.DEFAULT); return t === area || t === ui.fixed; };
  const hit = (x, y) => onRoom(x, y) && scene.hitCat((x - view.x) / view.s, (y - view.y) / view.s);
  const click = new Gtk.GestureClick({ propagation_phase: Gtk.PropagationPhase.CAPTURE });
  click.connect('pressed', (_g, _n, x, y) => { if (hit(x, y)) ui.meow(); });
  overlay.add_controller(click);
  const motion = new Gtk.EventControllerMotion();
  motion.connect('motion', (_m, x, y) => overlay.set_cursor_from_name(hit(x, y) ? 'pointer' : null));
  overlay.add_controller(motion);

  const win = new Gtk.ApplicationWindow({
    application: app, title: 'Pixel Desktop', child: overlay, css_classes: ['pd'],
    decorated: !!GLib.getenv('PD_WINDOWED'), default_width: 1366, default_height: 768,
  });
  // PD_SIZE=1920x1040 sets the test window size
  const [sw, sh] = (GLib.getenv('PD_SIZE') ?? '').split('x').map(Number);
  if (sw && sh) win.set_default_size(sw, sh);
  const keys = new Gtk.EventControllerKey();
  keys.connect('key-pressed', (_k, keyval) => { if (keyval === Gdk.KEY_Escape) ui.closeModals(); return false; });
  win.add_controller(keys);

  // Widgets follow GNOME Settings → Appearance (light/dark), live.
  const iface = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
  const applyTheme = () => ((GLib.getenv('PD_THEME') || iface.get_string('color-scheme')).endsWith('dark') ? win.add_css_class('dark') : win.remove_css_class('dark'));
  iface.connect('changed::color-scheme', applyTheme);
  applyTheme();

  // Animate only while the compositor shows us; a desktop covered by windows is "suspended" and costs nothing.
  GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.round(1000 / FPS), () => {
    const surface = win.get_surface();
    if (surface && !(surface.get_state() & Gdk.ToplevelState.SUSPENDED)) { scene.frame(); area.queue_draw(); }
    return GLib.SOURCE_CONTINUE;
  });

  win.connect('close-request', () => { flush(); return false; });
  win.present();
  ui.firstRun();

  // PD_SNAPSHOT=file.png renders the window to a PNG after a few seconds and quits (used for testing).
  const shot = GLib.getenv('PD_SNAPSHOT');
  if (shot) {
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, Number(GLib.getenv('PD_SNAPSHOT_MS') || 3000), () => {
      const paintable = new Gtk.WidgetPaintable({ widget: overlay }), snap = new Gtk.Snapshot();
      paintable.snapshot(snap, overlay.get_width(), overlay.get_height());
      win.get_renderer().render_texture(snap.to_node(), null).save_to_png(shot);
      app.quit();
      return GLib.SOURCE_REMOVE;
    });
  }
});
// Exit right after saving: tearing down the open evolution-data-server clients during normal JS shutdown segfaults.
app.connect('shutdown', () => { flush(); System.exit(0); });
app.run([]);
