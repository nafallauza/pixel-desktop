// Pegboard for GNOME: the board drawn with GTK + Cairo (no browser), so it stays light enough to live on the desktop.
// The extension launches this and pins it below all windows; PD_WINDOWED=1 runs it as a normal window for testing.
import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';
import { store, flush } from './store.js';
import { play } from './sound.js';
import { css, remFor, LIGHT, DARK } from './style.js';
import { drawBoard, drawShelf, drawCoverCat, SHELF_W, SHELF_H, CAT_BOX } from './draw.js';
import { createTodo } from './todo.js';
import { createCal } from './cal.js';
import { createSheets, DEFAULT_ACCENT } from './sheets.js';
import { H, V, box, label, iconButton, pad, dayKey, fLong, getJson, later } from './util.js';

// The cairo renderer keeps the process small; GL/Vulkan load the GPU driver (+60–140 MB).
GLib.setenv('GSK_RENDERER', 'cairo', false);
// Where each widget sits, in % of the screen: [left, top, width, height] (same as pegboard/style.css).
const SPOTS = { todo: [3, 6, 24, 80], cal: [70, 6, 27, 54], pomo: [70, 64, 13, 22], book: [84.5, 64, 12.5, 22] };
const WEATHER = [[0, 'Cerah'], [3, 'Berawan'], [48, 'Berkabut'], [57, 'Gerimis'], [67, 'Hujan'], [77, 'Salju'], [82, 'Hujan'], [86, 'Salju'], [99, 'Badai']];
const LEN = { fokus: 25 * 60e3, istirahat: 5 * 60e3 };
const settings = () => store.get('settings', {});

const app = new Gtk.Application({ application_id: 'io.github.nafallauza.PixelDesktop', flags: Gio.ApplicationFlags.NON_UNIQUE });
app.connect('activate', () => {
  const provider = new Gtk.CssProvider();
  // above USER priority: a custom theme in ~/.config/gtk-4.0/gtk.css would otherwise restyle our buttons
  Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_USER + 1);
  let rem = 16, t = LIGHT, accent = DEFAULT_ACCENT, size = [0, 0], cssKey = '';

  const board = new Gtk.DrawingArea({ hexpand: true, vexpand: true });
  board.set_draw_func((_a, cr, w, h) => { drawBoard(cr, w, h, rem, t); cr.$dispose(); });
  const fixed = new Gtk.Fixed();

  // ---------- clock + weather ----------
  const timeL = label('--:--', ['time']), todayL = label('', ['muted', 'today-line']);
  const clock = box(V, ['clock'], 0, [timeL, todayL]);
  let weather = '';
  function tickClock(now) {
    timeL.label = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    todayL.label = [fLong.format(now), weather].filter(Boolean).join(' · ');
  }
  async function loadWeather() {
    const s = settings();
    if (s.lat == null) weather = '';
    else {
      try {
        const j = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&current=temperature_2m,weather_code&timezone=auto`);
        const code = j.current.weather_code;
        weather = `${WEATHER.find(([max]) => code <= max)?.[1] ?? ''} ${Math.round(j.current.temperature_2m)}°`;
      } catch { /* offline: keep the last reading */ }
    }
    tickClock(new Date());
  }

  // ---------- pomodoro ----------
  // older versions kept `left` in seconds and `endsAt: null`
  const saved = store.get('pomo', null);
  const pomo = saved?.ms ? saved : { mode: 'fokus', day: '', count: 0, ...saved, left: (saved?.left ?? 1500) * 1000, endsAt: saved?.endsAt || 0, ms: true };
  const modeL = label('Fokus', ['muted'], { xalign: 0.5 }), timerL = label('25:00', ['timer'], { xalign: 0.5 }), countL = label('', ['muted', 'small'], { xalign: 0.5 });
  const startB = iconButton('media-playback-start-symbolic', 'Mulai', () => {
    if (pomo.endsAt) Object.assign(pomo, { left: Math.max(0, pomo.endsAt - Date.now()), endsAt: 0 });
    else pomo.endsAt = Date.now() + pomo.left;
    store.set('pomo', pomo); tickPomo(Date.now());
  }, ['accent']);
  const resetB = iconButton('view-refresh-symbolic', 'Ulang', () => { Object.assign(pomo, { mode: 'fokus', left: LEN.fokus, endsAt: 0 }); store.set('pomo', pomo); tickPomo(Date.now()); });
  const pomoCard = box(V, ['card', 'pomo'], 0, [
    box(V, [], 4, [modeL, timerL, box(H, [], 6, [startB, resetB], { halign: Gtk.Align.CENTER }), countL], { vexpand: true, valign: Gtk.Align.CENTER }),
  ]);
  function tickPomo(now) {
    const today = dayKey(new Date(now));
    if (pomo.day !== today) Object.assign(pomo, { day: today, count: 0 });
    if (pomo.endsAt) {
      pomo.left = Math.max(0, pomo.endsAt - now);
      if (!pomo.left) {
        if (now - pomo.endsAt < 10e3) play('chime');
        if (pomo.mode === 'fokus') {
          // the break starts when focus ended, so a timer that ran out while the PC slept doesn't start a fresh one
          const end = pomo.endsAt + LEN.istirahat;
          Object.assign(pomo, end > now ? { mode: 'istirahat', left: end - now, endsAt: end, count: pomo.count + 1 } : { mode: 'fokus', left: LEN.fokus, endsAt: 0, count: pomo.count + 1 });
        } else Object.assign(pomo, { mode: 'fokus', left: LEN.fokus, endsAt: 0 });
        store.set('pomo', pomo);
      }
    }
    const s = Math.ceil(pomo.left / 1000);
    timerL.label = `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
    modeL.label = pomo.mode === 'fokus' ? 'Fokus' : 'Istirahat';
    countL.label = pomo.count ? `${pomo.count} sesi hari ini` : '';
    pomo.endsAt ? pomoCard.add_css_class('running') : pomoCard.remove_css_class('running');
    startB.icon_name = pomo.endsAt ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
    startB.tooltip_text = pomo.endsAt ? 'Jeda' : 'Mulai';
  }

  // ---------- cards ----------
  const todo = createTodo();
  const cal = createCal();
  const sheets = createSheets({ googleLists: todo.lists, onSaved: () => { applyTheme(); cal.render(); loadWeather(); todo.sync(); } });
  const coverCat = new Gtk.DrawingArea({ halign: Gtk.Align.CENTER });
  coverCat.set_draw_func((_a, cr, w) => { drawCoverCat(cr, w, t.bookInk); cr.$dispose(); });
  const nameL = label('', [], { xalign: 0.5, ellipsize: 3 });
  const book = new Gtk.Button({ css_classes: ['book'], tooltip_text: 'Buka jurnal',
    child: box(V, ['cover'], 0, [box(V, [], 2, [coverCat, label('Jurnal', ['strong'], { xalign: 0.5 }), nameL], { vexpand: true, valign: Gtk.Align.CENTER })]) });
  book.connect('clicked', () => sheets.openJournal());

  // ---------- shelf + cat ----------
  let awake = false, tail = 0, catTimer = 0;
  const shelf = new Gtk.DrawingArea();
  shelf.set_draw_func((_a, cr, w) => { drawShelf(cr, w, t, accent, awake, tail); cr.$dispose(); });
  const bubble = label('meong~', ['bubble'], { visible: false });
  const onCat = (x, y) => {
    const s = shelf.get_width() / SHELF_W, [x0, y0, x1, y1] = CAT_BOX;
    return x >= x0 * s && x <= x1 * s && y >= y0 * s && y <= y1 * s;
  };
  function pet() {
    awake = true;
    const [sx, sy] = [shelf._x, shelf._y], s = shelf.get_width() / SHELF_W;
    fixed.move(bubble, sx + 150 * s, sy + 17 * s - bubble.measure(V, -1)[1] - 8);
    bubble.visible = true;
    play('meow');
    // the tail wags twice (0.9 s each) only while the cat is awake: nothing on the board animates on its own
    const start = Date.now();
    if (catTimer) GLib.source_remove(catTimer);
    catTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 33, () => {
      const ms = Date.now() - start, p = (ms % 900) / 900;
      tail = p < 0.35 ? -7 * p / 0.35 : p < 0.7 ? -7 + 11 * (p - 0.35) / 0.35 : 4 - 4 * (p - 0.7) / 0.3;
      if (ms >= 1800) { awake = false; tail = 0; bubble.visible = false; catTimer = 0; }
      shelf.queue_draw();
      return catTimer ? GLib.SOURCE_CONTINUE : GLib.SOURCE_REMOVE;
    });
  }
  const catClick = new Gtk.GestureClick();
  catClick.connect('pressed', (_g, _n, x, y) => { if (onCat(x, y)) pet(); });
  shelf.add_controller(catClick);
  const catHover = new Gtk.EventControllerMotion();
  catHover.connect('motion', (_m, x, y) => shelf.set_cursor_from_name(onCat(x, y) ? 'pointer' : null));
  shelf.add_controller(catHover);

  // ---------- dock ----------
  const widgets = [todo.widget, clock, cal.widget, pomoCard, book];
  const hideB = iconButton('view-conceal-symbolic', 'Sembunyikan widget', () => {
    const off = widgets[0].visible;
    widgets.forEach(w => { w.visible = !off; });
    hideB.icon_name = off ? 'view-reveal-symbolic' : 'view-conceal-symbolic';
    hideB.tooltip_text = off ? 'Tampilkan widget' : 'Sembunyikan widget';
  });
  const dock = box(H, ['dock'], 5, [hideB, iconButton('emblem-system-symbolic', 'Pengaturan', () => sheets.openSettings())], { halign: Gtk.Align.END, valign: Gtk.Align.END });

  // ---------- layout ----------
  const parts = { todo: todo.widget, cal: cal.widget, pomo: pomoCard, book };
  [...Object.values(parts), clock, shelf, bubble].forEach(w => fixed.put(w, 0, 0));
  function layout() {
    const [W, Hh] = size;
    if (!W) return;
    rem = remFor(W, Hh);
    applyCss();
    for (const [k, [x, y, w, h]] of Object.entries(SPOTS)) {
      fixed.move(parts[k], Math.round(W * x / 100), Math.round(Hh * y / 100));
      parts[k].set_size_request(Math.round(W * w / 100), Math.round(Hh * h / 100));
    }
    fixed.move(clock, Math.round(W * 0.33), Math.round(Hh * 0.07));
    const sw = Math.round(W * 0.31);
    shelf._x = Math.round(W * 0.33); shelf._y = Math.round(Hh * 0.66);
    fixed.move(shelf, shelf._x, shelf._y);
    shelf.set_content_width(sw); shelf.set_content_height(Math.round(sw * SHELF_H / SHELF_W));
    coverCat.set_content_width(Math.round(2.2 * rem)); coverCat.set_content_height(Math.round(2.2 * rem * 22 / 40));
    dock.margin_end = Math.round(W * 0.025); dock.margin_bottom = Math.round(Hh * 0.035);
    sheets.resize(W, rem);
  }
  board.connect('resize', (_a, w, h) => {
    if (w === size[0] && h === size[1]) return;
    size = [w, h];
    later(0, layout); // resizing children during allocation would warn and re-layout
  });

  // ---------- theme ----------
  const iface = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
  function applyCss() {
    const key = `${rem}|${t === DARK}|${accent}`;
    if (key === cssKey) return;
    cssKey = key;
    provider.load_from_string(css(rem, t, accent));
  }
  function applyTheme() {
    const s = settings(), mode = s.mode ?? 'auto';
    const dark = mode === 'dark' || (mode === 'auto' && (GLib.getenv('PD_THEME') || iface.get_string('color-scheme')).endsWith('dark'));
    t = dark ? DARK : LIGHT;
    accent = /^#[0-9a-f]{6}$/i.test(s.accent ?? '') ? s.accent : DEFAULT_ACCENT;
    Gtk.Settings.get_default().gtk_application_prefer_dark_theme = dark; // popovers and the date picker follow
    nameL.label = s.name ?? '';
    nameL.visible = !!s.name;
    applyCss();
    [board, shelf, coverCat].forEach(w => w.queue_draw());
  }
  iface.connect('changed::color-scheme', applyTheme);

  const overlay = new Gtk.Overlay({ child: board });
  [fixed, dock, sheets.layer].forEach(w => overlay.add_overlay(w));
  const win = new Gtk.ApplicationWindow({
    application: app, title: 'Pegboard', child: overlay, css_classes: ['pb'],
    decorated: !!GLib.getenv('PD_WINDOWED'), default_width: 1366, default_height: 768,
  });
  // PD_SIZE=1920x1040 sets the test window size
  const [sw, sh] = (GLib.getenv('PD_SIZE') ?? '').split('x').map(Number);
  if (sw && sh) win.set_default_size(sw, sh);
  const keys = new Gtk.EventControllerKey();
  keys.connect('key-pressed', (_k, keyval) => { if (keyval === Gdk.KEY_Escape && sheets.isOpen()) { sheets.close(); return true; } return false; });
  win.add_controller(keys);

  // ---------- ticking ----------
  let lastMinute = -1, lastDay = dayKey(new Date());
  function tick() {
    const now = new Date();
    if (pomo.endsAt) tickPomo(+now); // an idle timer needs no repaint every second
    if (now.getMinutes() === lastMinute) return;
    lastMinute = now.getMinutes();
    tickClock(now);
    cal.minute();
    if (dayKey(now) !== lastDay) { lastDay = dayKey(now); tickPomo(+now); todo.render(); }
  }

  applyTheme();
  tickPomo(Date.now());
  tick();
  loadWeather();
  todo.sync(true);
  cal.refresh();
  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => { tick(); return GLib.SOURCE_CONTINUE; });
  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 30 * 60, () => { loadWeather(); return GLib.SOURCE_CONTINUE; });
  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 10 * 60, () => { todo.sync(true); cal.refresh(); return GLib.SOURCE_CONTINUE; });

  win.connect('close-request', () => { flush(); return false; });
  win.present();

  // PD_SNAPSHOT=file.png renders the window to a PNG after a few seconds and quits (used for testing).
  // PD_OPEN=journal|settings|cat opens that first, for screenshots.
  const open = GLib.getenv('PD_OPEN');
  if (open) later(1500, () => (open === 'cat' ? pet() : open === 'journal' ? sheets.openJournal() : sheets.openSettings()));
  const shot = GLib.getenv('PD_SNAPSHOT');
  if (shot) {
    later(Number(GLib.getenv('PD_SNAPSHOT_MS') || 3000), () => {
      const paintable = new Gtk.WidgetPaintable({ widget: overlay }), snap = new Gtk.Snapshot();
      paintable.snapshot(snap, overlay.get_width(), overlay.get_height());
      win.get_renderer().render_texture(snap.to_node(), null).save_to_png(shot);
      app.quit();
    });
  }
});
// Exit right after saving: tearing down the open evolution-data-server clients during normal JS shutdown segfaults.
app.connect('shutdown', () => { flush(); System.exit(0); });
app.run([]);
