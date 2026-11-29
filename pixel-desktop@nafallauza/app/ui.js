// Widgets drawn over the room: clock, calendar, pomodoro, to-do, journal, sticky notes, settings.
import Gtk from 'gi://Gtk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import { store } from './store.js';
import { play } from './sound.js';
import { parseIcs } from './ics.js';
import * as Google from './google.js';
import cairo from 'cairo';
import { drawBook, BOOK_W, BOOK_H, BOOK_SCALE, PLATE } from './book.js';
import { parseTime, dueText } from './when.js';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async');
const http = new Soup.Session({ timeout: 20, user_agent: 'PixelDesktop/1.0' });
async function get(url) {
  const msg = Soup.Message.new('GET', url);
  const bytes = await http.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, null);
  if (msg.get_status() !== 200) throw new Error(`HTTP ${msg.get_status()}`);
  return new TextDecoder().decode(bytes.get_data());
}

const H = Gtk.Orientation.HORIZONTAL, V = Gtk.Orientation.VERTICAL;
const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const label = (text = '', css = [], props = {}) => new Gtk.Label({ label: text, css_classes: css, xalign: 0, ...props });
function button(text, css, onClick) {
  const b = new Gtk.Button({ label: text, css_classes: css, valign: Gtk.Align.CENTER });
  b.connect('clicked', onClick);
  return b;
}
function iconButton(icon, tip, onClick, css = []) {
  const b = new Gtk.Button({ icon_name: icon, tooltip_text: tip, css_classes: ['btn', 'icon', ...css], valign: Gtk.Align.CENTER });
  b.connect('clicked', onClick);
  return b;
}
function box(orientation, css = [], spacing = 0, kids = [], props = {}) {
  const b = new Gtk.Box({ orientation, spacing, css_classes: css, ...props });
  kids.forEach(k => b.append(k));
  return b;
}
const clear = b => { let c; while ((c = b.get_first_child())) b.remove(c); };
function textView(text, css, onChange) {
  const tv = new Gtk.TextView({ wrap_mode: Gtk.WrapMode.WORD_CHAR, css_classes: css, vexpand: true });
  tv.buffer.text = text;
  tv.buffer.connect('changed', () => onChange(tv.buffer.text));
  return tv;
}
const fmt = opts => new Intl.DateTimeFormat('id-ID', opts);
const fmtDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtMonth = fmt({ month: 'long', year: 'numeric' });
const fmtShort = fmt({ day: 'numeric', month: 'short' });
const fmtLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const fmtTime = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const keyDate = k => new Date(`${k}T00:00`);

// Calendar popover for a deadline; onPick gets 'YYYY-MM-DD', or null for "Hapus".
function pickDate(anchor, current, onPick) {
  const cal = new Gtk.Calendar();
  if (current) { const d = keyDate(current); cal.select_day(GLib.DateTime.new_local(d.getFullYear(), d.getMonth() + 1, d.getDate(), 0, 0, 0)); }
  const pop = new Gtk.Popover({ has_arrow: false, css_classes: ['picker'] });
  let picked;
  const done = key => { picked = key; pop.popdown(); };
  const inDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); };
  pop.child = box(V, [], 6, [cal, box(H, [], 6, [
    button('Hari ini', ['btn', 'sm'], () => done(inDays(0))), button('Besok', ['btn', 'sm'], () => done(inDays(1))),
    ...(current ? [button('Hapus', ['btn', 'sm'], () => done(null))] : []),
  ])]);
  // the month arrows also "select" a day in the new month; only a click inside the shown month picks
  let shown = `${cal.year}-${cal.month}`;
  cal.connect('day-selected', () => {
    const d = cal.get_date(), m = `${d.get_year()}-${d.get_month() - 1}`;
    if (m !== shown) { shown = m; return; }
    done(`${d.get_year()}-${pad(d.get_month())}-${pad(d.get_day_of_month())}`);
  });
  pop.set_parent(anchor);
  // pick after unparenting: the pick re-renders the list and may destroy the anchor
  pop.connect('closed', () => GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
    pop.unparent();
    if (picked !== undefined) onPick(picked);
    return GLib.SOURCE_REMOVE;
  }));
  pop.popup();
}

/**
 * @param scene    room from scene.js
 * @param toScreen (sceneX, sceneY) -> [x, y] in window coordinates
 * @returns { fixed, dock, modals[] } to stack over the drawing area
 */
export function createUI(scene, toScreen) {
  let settings = store.get('settings', { name: '', city: '', cat: 'Mochi' });
  const fixed = new Gtk.Fixed();

  // ---------- cards + dragging ----------
  // A position is a px offset from the nearest window edge ({x, y, r, b}), so cards stay put when the window resizes.
  const pos = store.get('pos', {});
  const cards = new Map(); // widget -> position object
  // GtkFixed gives children their minimum size, so measure that (natural is wider for wrapping/ellipsized labels)
  // The room's size, not the Fixed's: a Fixed grows to fit a card hanging off the edge, which would push bottom-anchored cards further out.
  const roomW = () => fixed.get_parent()?.get_width() ?? 0, roomH = () => fixed.get_parent()?.get_height() ?? 0;
  const size = w => { const [cw] = w.measure(H, -1); const [ch] = w.measure(V, cw); return [cw, ch]; };
  function place(w) {
    const p = cards.get(w), W = roomW(), Hh = roomH();
    if (!W) return;
    const [cw, ch] = size(w);
    const left = Math.round(Math.min(Math.max(0, p.r ? W - p.x - cw : p.x), W - 60));
    const top = Math.round(Math.min(Math.max(0, p.b ? Hh - p.y - ch : p.y), Hh - 40));
    if (w._at?.[0] !== left || w._at?.[1] !== top) { fixed.move(w, left, top); w._at = [left, top]; }
  }
  function anchor(p, w, left, top) {
    const [cw, ch] = size(w), W = roomW(), Hh = roomH();
    p.r = left + cw / 2 > W / 2; p.b = top + ch / 2 > Hh / 2;
    p.x = p.r ? W - left - cw : left; p.y = p.b ? Hh - top - ch : top;
  }
  const placeAll = () => cards.forEach((_p, w) => place(w));

  function card(title, headCss, width) {
    const head = box(H, ['wh', ...headCss], 8, [label(title.toUpperCase(), ['wt'], { hexpand: true })]);
    const body = box(V, ['wb'], 6);
    const c = box(V, ['w'], 0, [head, body]);
    c.set_size_request(width, -1);
    c._head = head;
    return { c, head, body };
  }
  function addCard(w, p, onMoved) {
    cards.set(w, p);
    w._moved = onMoved;
    fixed.put(w, 0, 0);
    place(w);
  }

  // One drag gesture on the (stationary) Fixed: offsets stay stable while the card moves.
  // Capture phase + a 6px threshold: a plain press still reaches buttons (the book cover is both a button and the handle).
  const drag = new Gtk.GestureDrag({ propagation_phase: Gtk.PropagationPhase.CAPTURE });
  let dragging = null;
  drag.connect('drag-begin', (_g, x, y) => {
    dragging = null;
    const t = fixed.pick(x, y, Gtk.PickFlags.DEFAULT);
    let w = t;
    while (w && w.get_parent() !== fixed) w = w.get_parent();
    // the press must be inside the card's handle, and not on another button inside it
    let onHandle = false;
    for (let n = t; w && n && n !== w; n = n.get_parent()) {
      if (n === w._head) { onHandle = true; break; }
      if (n instanceof Gtk.Button) break;
    }
    if (!onHandle || !cards.has(w)) return drag.set_state(Gtk.EventSequenceState.DENIED);
    dragging = { w, start: [...w._at], claimed: false };
  });
  drag.connect('drag-update', (_g, dx, dy) => {
    if (!dragging) return;
    if (!dragging.claimed) {
      if (Math.hypot(dx, dy) < 6) return;
      dragging.claimed = true;
      drag.set_state(Gtk.EventSequenceState.CLAIMED);
    }
    const { w, start } = dragging;
    anchor(cards.get(w), w, start[0] + dx, start[1] + dy);
    place(w);
  });
  drag.connect('drag-end', () => { if (dragging?.claimed) dragging.w._moved(); dragging = null; });
  fixed.add_controller(drag);

  // ---------- clock + weather ----------
  const LABEL = { cerah: 'CERAH', berawan: 'BERAWAN', hujan: 'HUJAN', badai: 'BADAI' };
  const DEMO = [null, ['pagi', 'cerah'], ['siang', 'cerah'], ['sore', 'berawan'], ['malam', 'cerah'], ['siang', 'hujan'], ['malam', 'badai']];
  const weather = { kind: null, temp: null };
  let demo = 0;
  const phaseOf = h => (h >= 5 && h < 10 ? 'pagi' : h >= 10 && h < 15 ? 'siang' : h >= 15 && h < 18 ? 'sore' : 'malam');
  const kindOf = c => (c >= 95 ? 'badai' : (c >= 51 && c <= 67) || (c >= 80 && c <= 82) ? 'hujan' : c <= 1 ? 'cerah' : 'berawan');

  const clock = card('Jam', [], 330);
  const weatherBtn = button('…', ['weather'], () => { demo = (demo + 1) % DEMO.length; applyEnv(); });
  weatherBtn.set_tooltip_text('Klik untuk mode demo cuaca');
  clock.head.append(weatherBtn);
  const timeL = label('--:--', ['time']), dateL = label(), greetL = label('', ['greet']);
  [timeL, dateL, greetL].forEach(w => clock.body.append(w));

  function applyEnv() {
    const d = DEMO[demo];
    scene.setEnv(d ? { phase: d[0], weather: d[1] } : { phase: phaseOf(new Date().getHours()), weather: weather.kind || 'cerah' });
    weatherBtn.label = d ? `DEMO ${d[0].toUpperCase()}` : weather.kind ? `${LABEL[weather.kind]} ${weather.temp}°C` : settings.lat == null ? 'ATUR KOTA' : '…';
  }
  async function fetchWeather() {
    if (settings.lat != null) {
      try {
        const j = JSON.parse(await get(`https://api.open-meteo.com/v1/forecast?latitude=${settings.lat}&longitude=${settings.lon}&current=temperature_2m,weather_code&timezone=auto`));
        weather.kind = kindOf(j.current.weather_code);
        weather.temp = Math.round(j.current.temperature_2m);
      } catch { /* offline: keep last reading */ }
    }
    applyEnv();
  }

  // ---------- calendar ----------
  const ICS = 'https://calendar.google.com/calendar/ical/id.indonesian%23holiday%40group.v.calendar.google.com/public/basic.ics';
  let holidays = store.get('holidays', { at: 0, map: {} });
  const calMonth = new Date(); calMonth.setDate(1);
  const cal = card('Kalender', ['red'], 330);
  const syncL = label('', ['muted']);
  cal.head.append(syncL);
  const calTitle = label('', ['strong'], { hexpand: true, xalign: 0.5 });
  const shiftMonth = n => { calMonth.setMonth(calMonth.getMonth() + n); renderCal(); };
  cal.body.append(box(H, ['calnav'], 6, [button('‹', ['btn', 'sm'], () => shiftMonth(-1)), calTitle, button('›', ['btn', 'sm'], () => shiftMonth(1))]));
  const grid = new Gtk.Grid({ column_homogeneous: true, row_spacing: 2, column_spacing: 2, css_classes: ['grid'] });
  ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].forEach((t, i) => grid.attach(label(t, ['dow'], { xalign: 0.5 }), i, 0, 1, 1));
  let selDay = dayKey(new Date());
  const cells = Array.from({ length: 42 }, (_, i) => {
    const b = new Gtk.Button({ label: '', css_classes: ['d'] });
    b.connect('clicked', () => { selDay = b._key; showForm(false); renderCal(); });
    grid.attach(b, i % 7, 1 + Math.floor(i / 7), 1, 1);
    return b;
  });
  cal.body.append(grid);

  // Agenda of the selected day: holidays, then Google Calendar events. Fixed height so the card never grows.
  const esc = s => GLib.markup_escape_text(s, -1);
  let calList = [], events = [], evRange = '';
  const agendaT = label('', ['small-head'], { hexpand: true, ellipsize: 3 });
  const addEvB = iconButton('list-add-symbolic', 'Tambah jadwal', () => openEventForm(), ['sm']);
  const agendaList = box(V, ['agenda'], 2, [], { height_request: 140 });
  const timeE = new Gtk.Entry({ placeholder_text: '09:00', width_chars: 8, max_width_chars: 8, max_length: 13, tooltip_text: 'Jam, mis. 09:00 atau 09:00-10:30. Kosong = seharian' });
  const titleE = new Gtk.Entry({ placeholder_text: 'Mau ngapain?', hexpand: true, max_length: 80 });
  const calDrop = new Gtk.DropDown({ hexpand: true });
  const evErr = label('', ['muted'], { wrap: true });
  const formBox = box(V, [], 6, [
    box(H, [], 6, [timeE, titleE]),
    box(H, [], 6, [calDrop, button('Batal', ['btn', 'sm'], () => showForm(false)), button('Simpan', ['btn', 'sm', 'primary'], saveEvent)]),
    evErr,
  ], { visible: false, height_request: 140 });
  const nextL = label('', ['muted'], { ellipsize: 3 });
  cal.body.append(box(V, ['upcoming'], 4, [box(H, [], 6, [agendaT, addEvB]), agendaList, formBox, nextL]));
  timeE.connect('activate', () => titleE.grab_focus());
  titleE.connect('activate', saveEvent);
  function showForm(on) { formBox.visible = on; agendaList.visible = !on; }

  const gridStart = () => { const y = calMonth.getFullYear(), m = calMonth.getMonth(); return new Date(y, m, 1 - ((new Date(y, m, 1).getDay() + 6) % 7)); };
  function renderCal() {
    const m = calMonth.getMonth(), today = dayKey(new Date()), map = holidays.map, start = gridStart();
    calTitle.label = fmtMonth.format(calMonth);
    cells.forEach((b, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = dayKey(d), names = map[k];
      const cuti = names && names.every(n => /^Cuti Bersama/i.test(n));
      b.label = String(d.getDate());
      b._key = k;
      b.css_classes = ['d', d.getMonth() !== m && 'off', d.getDay() === 0 && 'sun', names && (cuti ? 'cuti' : 'hol'), k === today && 'today', k === selDay && 'sel'].filter(Boolean);
      b.set_tooltip_text(names ? names.join(', ') : null);
    });
    const next = Object.keys(map).filter(k => k > today).sort()[0];
    nextL.set_markup(next ? `Libur berikutnya: <span foreground="#e0705f">${fmtShort.format(keyDate(next))}</span> · ${esc(map[next][0])}` : '');
    syncL.label = Object.keys(map).length ? '' : 'TANPA SINKRON';
    if (evRange !== dayKey(start)) loadEvents();
    renderAgenda();
  }

  function renderAgenda() {
    clear(agendaList);
    const now = new Date(), isToday = selDay === dayKey(now), dayStart = keyDate(selDay);
    const dayEnd = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() + 1);
    agendaT.label = `${isToday ? 'HARI INI · ' : ''}${fmtLong.format(dayStart)}`.toUpperCase();
    const rows = (holidays.map[selDay] ?? []).map(n => ({ markup: `<span foreground="#e0705f">LIBUR</span>  ${esc(n)}`, tip: n }));
    // today: hide what already ended
    for (const e of events.filter(e => e.start < dayEnd && (e.end > dayStart || e.start >= dayStart) && (!isToday || e.allDay || e.end > now))) {
      const c = calList.find(x => x.uid === e.cal), when = e.allDay ? 'SEHARI' : fmtTime(e.start);
      rows.push({
        markup: `<span foreground="${c?.color || '#3f6f74'}">█</span> <b>${when}</b>  ${esc(e.title || '(tanpa judul)')}`,
        tip: `${e.allDay ? 'Seharian' : `${fmtTime(e.start)}–${fmtTime(e.end)}`} · ${e.title} (${c?.name ?? ''})`,
        now: !e.allDay && e.start <= now,
      });
    }
    const MAX = 5, shown = rows.length > MAX ? rows.slice(0, MAX - 1) : rows;
    for (const r of shown) {
      const l = label('', r.now ? ['ev', 'now'] : ['ev'], { ellipsize: 3, tooltip_text: r.tip });
      l.set_markup(r.markup);
      agendaList.append(l);
    }
    if (rows.length > MAX) agendaList.append(label(`+${rows.length - shown.length} lagi`, ['muted'], { tooltip_text: rows.slice(MAX - 1).map(r => r.tip).join('\n') }));
    if (!rows.length) agendaList.append(label(!calList.length ? 'Kalender Google belum tersambung (Pengaturan GNOME → Akun Online).' : isToday ? 'Tidak ada jadwal lagi hari ini.' : 'Tidak ada jadwal.', ['muted'], { wrap: true }));
  }

  // Google Calendar events for the 6 weeks the grid shows; pull = ask Google for fresh data first
  async function loadEvents(pull = false) {
    const start = gridStart(), end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 42), key = dayKey(start);
    evRange = key;
    try {
      calList = await Google.calendars();
      if (pull) {
        await Promise.all(calList.map(c => Google.refresh(c.uid, true).catch(() => {})));
        // the refresh only starts the download; read again once it has had time to land
        GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 30, () => { if (evRange === key) loadEvents(); return GLib.SOURCE_REMOVE; });
      }
      const evs = await Google.events(calList.map(c => c.uid), start, end);
      if (evRange !== key) return; // the month changed meanwhile; that load renders
      events = evs;
    } catch (e) { console.error('pixel-desktop: calendar', e.message); }
    addEvB.sensitive = calList.length > 0;
    renderAgenda();
  }

  function openEventForm() {
    calDrop.model = Gtk.StringList.new(calList.map(c => c.name));
    calDrop.selected = Math.max(0, calList.findIndex(c => c.uid === settings.calDest));
    timeE.text = ''; titleE.text = '';
    evErr.label = 'Jam kosong = seharian. Bisa juga 09:00-10:30.';
    showForm(true);
    timeE.grab_focus();
  }
  async function saveEvent() {
    const t = parseTime(timeE.text), title = titleE.text.trim(), c = calList[calDrop.selected];
    if (t === undefined) { evErr.label = 'Jam tidak terbaca. Contoh: 09:00 atau 09:00-10:30.'; return; }
    if (!title) { evErr.label = 'Isi dulu mau ngapain.'; return; }
    if (!c) return;
    const day = keyDate(selDay), at = ([h, mi]) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, mi);
    const start = t ? at(t.start) : day;
    const end = t ? (t.end ? at(t.end) : new Date(+start + 3600e3)) : new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    settings.calDest = c.uid;
    store.set('settings', settings);
    events = [...events, { cal: c.uid, title, start, end, allDay: !t }].sort((a, b) => a.start - b.start); // shown until the re-read
    showForm(false);
    renderAgenda();
    try { await Google.addEvent(c.uid, title, start, end, !t); } catch (e) { syncL.label = 'GAGAL SIMPAN'; console.error('pixel-desktop: calendar', e.message); }
    loadEvents();
  }
  async function loadHolidays() {
    renderCal();
    if (Date.now() - holidays.at < 7 * 864e5) return;
    try {
      const map = parseIcs(await get(ICS));
      if (Object.keys(map).length) { holidays = { at: Date.now(), map }; store.set('holidays', holidays); }
    } catch { /* offline: keep the cached copy */ }
    renderCal();
  }

  // ---------- pomodoro ----------
  const LEN = { fokus: 25 * 60, istirahat: 5 * 60 };
  const pomo = store.get('pomo', { mode: 'fokus', left: LEN.fokus, endsAt: null, day: '', count: 0 });
  const pom = card('Pomodoro', ['red'], 330);
  const countL = label('', ['muted']);
  pom.head.append(countL);
  const modeL = label('FOKUS', ['pomomode']), pomoT = label('25:00', ['time']);
  const startB = button('Mulai', ['btn'], () => { pomo.endsAt = pomo.endsAt ? null : Date.now() + pomo.left * 1000; store.set('pomo', pomo); tickPomo(); });
  const resetB = button('Ulang', ['btn'], () => { Object.assign(pomo, { mode: 'fokus', left: LEN.fokus, endsAt: null }); store.set('pomo', pomo); tickPomo(); });
  pom.body.append(box(H, [], 8, [box(V, [], 0, [modeL, pomoT], { hexpand: true }), box(V, [], 8, [startB, resetB])]));

  function tickPomo() {
    if (pomo.endsAt) {
      pomo.left = Math.max(0, Math.round((pomo.endsAt - Date.now()) / 1000));
      if (!pomo.left) {
        // chained from the old end time, so a timer that ran out while the app was closed doesn't start a fresh break
        if (Date.now() - pomo.endsAt < 10000) play('chime');
        if (pomo.mode === 'fokus') {
          const end = pomo.endsAt + LEN.istirahat * 1000;
          Object.assign(pomo, { mode: 'istirahat', left: LEN.istirahat, endsAt: end, count: pomo.count + 1 });
          if (end <= Date.now()) Object.assign(pomo, { mode: 'fokus', left: LEN.fokus, endsAt: null });
        } else Object.assign(pomo, { mode: 'fokus', left: LEN.fokus, endsAt: null });
        store.set('pomo', pomo);
        return tickPomo();
      }
    }
    pomoT.label = `${pad(Math.floor(pomo.left / 60))}:${pad(pomo.left % 60)}`;
    modeL.label = pomo.mode === 'fokus' ? 'FOKUS' : 'ISTIRAHAT';
    startB.label = pomo.endsAt ? 'Jeda' : 'Mulai';
    countL.label = `SESI ${pomo.count}`;
    scene.setCatSleep(pomo.mode === 'fokus' && !!pomo.endsAt);
    scene.setBreak(pomo.mode === 'istirahat' && !!pomo.endsAt);
  }

  // ---------- to-do: local tasks + Google Tasks lists (through GNOME Online Accounts) ----------
  const STATUS = { belum: 'BELUM MULAI', proses: 'DIKERJAKAN' };
  const NEXT = { belum: 'proses', proses: 'selesai' };
  let todos = store.get('todos', []);
  let gLists = [], gTasks = [];
  const proses = store.get('gtProses', {}); // Google Tasks has no "in progress", so that flag stays on this laptop
  const todo = card('Tugas', ['yellow'], 320);
  const gL = label('', ['muted']);
  todo.head.append(gL);
  const chosen = () => gLists.filter(l => (settings.gtLists ?? []).includes(l.uid)).map(l => l.uid);
  const tagOf = uid => (gLists.find(l => l.uid === uid)?.name.match(/\p{L}+/gu) ?? ['?']).map(w => w[0].toUpperCase()).join('').slice(0, 3);
  const isToday = ms => ms && new Date(ms).toDateString() === new Date().toDateString();

  const entry = new Gtk.Entry({ placeholder_text: 'Tugas baru…', hexpand: true, max_length: 80 });
  // deadline for the next new task, picked with the calendar button beside the entry
  let newDue = null;
  const newDueB = iconButton('x-office-calendar-symbolic', 'Deadline', () => pickDate(newDueB, newDue, key => { newDue = key; showNewDue(); }));
  const showNewDue = () => {
    if (newDue) newDueB.label = fmtShort.format(keyDate(newDue)); else newDueB.icon_name = 'x-office-calendar-symbolic';
    newDueB.tooltip_text = newDue ? `Deadline ${fmtLong.format(keyDate(newDue))} · klik untuk ganti` : 'Deadline';
  };
  const addTodo = () => {
    const text = entry.text.trim();
    if (!text) return;
    const due = newDue;
    entry.text = '';
    newDue = null; showNewDue();
    const dest = chosen()[0];
    if (dest) {
      gTasks.unshift({ uid: null, list: dest, name: text, done: false, due }); // shown until the sync returns the real task
      renderTodos();
      remote(Google.add(dest, text, due));
    } else { todos.push({ text, status: 'belum', due }); saveTodos(); }
  };
  entry.connect('activate', addTodo);
  todo.body.append(box(H, [], 6, [entry, newDueB, button('Tambah', ['btn'], addTodo)]));
  const list = box(V, ['todos']);
  const doneList = box(V, ['todos']);
  const doneBox = box(V, ['done'], 2, [label('SELESAI', ['donehead']), doneList]);
  todo.body.append(list);
  todo.body.append(doneBox);
  const saveTodos = () => { store.set('todos', todos); renderTodos(); };

  // Every Google change shows right away, is written through GNOME, then confirmed by a fresh read.
  async function remote(promise) {
    try { await promise; } catch (e) { gL.label = 'GAGAL SIMPAN'; console.error('pixel-desktop: google tasks', e.message); }
    syncGoogle();
  }
  async function syncGoogle(pull = false) {
    try { gLists = await Google.lists(); } catch { gLists = []; }
    if (settings.gtLists === undefined && gLists.length) { settings.gtLists = [gLists[0].uid]; store.set('settings', settings); }
    const ids = chosen();
    if (!ids.length) { gTasks = []; gL.label = ''; renderTodos(); return; }
    gL.label = 'SINKRON…';
    try {
      if (pull) await Promise.all(ids.map(id => Google.refresh(id).catch(() => {})));
      gTasks = (await Promise.all(ids.map(id => Google.tasks(id)))).flat().sort((a, b) => b.created - a.created);
      for (const uid of Object.keys(proses)) if (!gTasks.some(t => t.uid === uid)) delete proses[uid];
      store.set('gtProses', proses);
      gL.label = 'GOOGLE';
    } catch { gL.label = 'OFFLINE'; }
    renderTodos();
  }
  function setGoogle(t, to) {
    if (!t.uid) return;
    if (to === 'proses') proses[t.uid] = true; else delete proses[t.uid];
    store.set('gtProses', proses);
    const done = to === 'selesai';
    if (done !== t.done) {
      t.done = done;
      t.completedAt = done ? Date.now() : 0;
      remote(Google.setDone(t, done));
    }
    renderTodos();
  }

  function renderTodos() {
    clear(list); clear(doneList);
    const items = [
      ...gTasks.map(t => ({ text: t.name, status: t.done ? 'selesai' : proses[t.uid] ? 'proses' : 'belum', due: t.due, g: t })),
      ...todos.map(t => ({ text: t.text, status: t.status, due: t.due, local: t })),
    ];
    // shortcut: no scrolling, the card shows at most 8 open and 5 done tasks; add a scroller if people keep more
    // nearest deadline first, tasks without one keep their order after them
    const open = items.filter(i => i.status !== 'selesai').sort((a, b) => (a.due ?? '9999-12-31').localeCompare(b.due ?? '9999-12-31'));
    const today = dayKey(new Date());
    const setDue = (i, key) => {
      if (i.g) { if (!i.g.uid) return; i.g.due = key; remote(Google.setDue(i.g, key)); renderTodos(); } else { i.local.due = key; saveTodos(); }
    };
    const dueButton = i => {
      const d = dueText(i.due, today, fmtShort.format(keyDate(i.due)));
      const b = new Gtk.Button({ css_classes: ['due', d.late && 'late', d.soon && 'soon'].filter(Boolean), halign: Gtk.Align.START,
        tooltip_text: `Deadline ${fmtLong.format(keyDate(i.due))} · klik untuk ganti`,
        child: box(H, [], 4, [new Gtk.Image({ icon_name: 'x-office-calendar-symbolic', pixel_size: 12 }), label(d.text)]) });
      b.connect('clicked', () => pickDate(b, i.due, key => setDue(i, key)));
      return b;
    };
    const done = items.filter(i => i.status === 'selesai' && (i.local || isToday(i.g.completedAt)));
    const change = (i, to) => (i.g ? setGoogle(i.g, to) : ((i.local.status = to), saveTodos()));
    const many = chosen().length > 1;
    const trailing = i => i.g
      ? label(many ? tagOf(i.g.list) : '', ['tag'], { tooltip_text: (l => l && `${l.name} · ${l.account}`)(gLists.find(l => l.uid === i.g.list)) ?? null, width_chars: 3, xalign: 0.5 })
      : Object.assign(button('×', ['x'], () => { todos = todos.filter(o => o !== i.local); saveTodos(); }), { tooltip_text: 'Hapus' });
    for (const i of open.slice(0, 8)) {
      const chip = button(STATUS[i.status], ['chip', i.status], () => change(i, NEXT[i.status]));
      chip.set_tooltip_text('Klik untuk ganti status');
      const text = box(V, [], 0, [label(i.text, [], { wrap: true, wrap_mode: 2 })], { hexpand: true, valign: Gtk.Align.CENTER });
      if (i.due) text.append(dueButton(i));
      const pick = i.due || (i.g && !i.g.uid) ? null : iconButton('x-office-calendar-symbolic', 'Atur deadline', () => pickDate(pick, null, key => setDue(i, key)), ['ghost']);
      list.append(box(H, ['row'], 6, [chip, text, ...(pick ? [pick] : []), trailing(i)]));
    }
    if (open.length > 8) list.append(label(`+${open.length - 8} tugas lagi`, ['muted']));
    for (const i of done.slice(0, 5))
      doneList.append(box(H, ['row'], 6, [label(i.text, [], { hexpand: true, wrap: true, wrap_mode: 2 }), button('batal', ['btn', 'sm'], () => change(i, 'proses')), trailing(i)]));
    doneBox.visible = done.length > 0;
  }

  // ---------- journal ----------
  const QUESTIONS = [
    'Apa satu hal kecil yang bikin kamu senyum hari ini?',
    'Apa yang ingin kamu selesaikan sebelum tidur?',
    'Siapa yang ingin kamu ucapkan terima kasih hari ini?',
    'Apa yang paling bikin capek hari ini, dan kenapa?',
    'Kalau hari ini diberi judul, judulnya apa?',
    'Apa hal baru yang kamu pelajari hari ini?',
    'Apa yang bisa kamu lepaskan supaya besok lebih ringan?',
    'Makanan apa yang paling enak hari ini?',
    'Momen apa yang ingin kamu ingat dari hari ini?',
    'Apa satu hal yang kamu banggakan dari dirimu hari ini?',
    'Lagu apa yang cocok jadi soundtrack hari ini?',
    'Apa yang sedang kamu tunggu-tunggu minggu ini?',
    'Kalau bisa mengulang satu jam tadi, apa yang kamu ubah?',
    'Apa yang membuatmu merasa tenang hari ini?',
  ];
  const MOODS = ['senang', 'tenang', 'biasa', 'capek', 'sedih'];
  const journal = store.get('journal', {});
  let jDay = new Date(), jLoading = false;

  const bookSurface = drawBook(), S = BOOK_SCALE;
  const bookArt = new Gtk.DrawingArea({ content_width: BOOK_W * S, content_height: BOOK_H * S });
  bookArt.set_draw_func((_a, cr) => {
    cr.scale(S, S);
    cr.setSourceSurface(bookSurface, 0, 0);
    cr.getSource().setFilter(cairo.Filter.NEAREST);
    cr.paint();
    cr.$dispose();
  });
  const bookName = label('', ['book-name'], { xalign: 0.5, ellipsize: 3 });
  const plateText = box(V, [], 0, [label('JURNAL', ['book-title'], { xalign: 0.5 }), bookName], {
    halign: Gtk.Align.START, valign: Gtk.Align.START, width_request: PLATE.w * S,
    margin_start: PLATE.x * S, margin_top: PLATE.y * S + (bookName.visible ? 2 : 12),
  });
  const coverArt = new Gtk.Overlay({ child: bookArt });
  coverArt.add_overlay(plateText);
  const cover = new Gtk.Button({ child: coverArt, css_classes: ['cover'] });
  cover.set_tooltip_text('Buka jurnal · geser untuk memindahkan');
  const book = box(V, ['book'], 0, [cover]);
  book._head = cover;

  const jDate = label('', ['strong'], { hexpand: true, xalign: 0.5 });
  const jQ = label('', ['q'], { wrap: true });
  const moodBox = new Gtk.FlowBox({ selection_mode: Gtk.SelectionMode.NONE, max_children_per_line: 3, column_spacing: 6, row_spacing: 6 });
  const moodBtns = MOODS.map(name => { const b = button(name, ['btn', 'mood', name], () => setMood(name)); moodBox.append(b); return b; });
  const jText = textView('', ['jtext'], text => { if (!jLoading) { journal[dayKey(jDay)] = { ...journal[dayKey(jDay)], text }; store.set('journal', journal); } });
  const jNext = button('›', ['btn', 'sm'], () => { jDay.setDate(jDay.getDate() + 1); renderJournal(); });
  const journalModal = box(V, ['modal'], 0, [box(H, ['spread'], 4, [
    box(V, ['page'], 10, [
      box(H, [], 6, [button('‹', ['btn', 'sm'], () => { jDay.setDate(jDay.getDate() - 1); renderJournal(); }), jDate, jNext]),
      jQ, label('PERASAAN HARI INI', ['small-head']), moodBox,
    ], { hexpand: true }),
    box(V, ['page', 'lined'], 10, [
      new Gtk.ScrolledWindow({ child: jText, vexpand: true, hscrollbar_policy: Gtk.PolicyType.NEVER }),
      Object.assign(button('Tutup', ['btn'], () => (journalModal.visible = false)), { halign: Gtk.Align.END }),
    ], { hexpand: true }),
  ], { halign: Gtk.Align.CENTER, valign: Gtk.Align.CENTER, vexpand: true, width_request: 820, height_request: 500, homogeneous: true })], { visible: false });
  cover.connect('clicked', () => { jDay = new Date(); renderJournal(); journalModal.visible = true; jText.grab_focus(); });

  function setMood(name) {
    const k = dayKey(jDay), cur = journal[k]?.mood;
    journal[k] = { ...journal[k], mood: cur === name ? null : name };
    store.set('journal', journal);
    renderJournal();
  }
  function renderJournal() {
    const k = dayKey(jDay), entryJ = journal[k] || {};
    const doy = Math.floor((jDay - new Date(jDay.getFullYear(), 0, 0)) / 864e5);
    jDate.label = fmtLong.format(jDay);
    jQ.label = QUESTIONS[doy % QUESTIONS.length];
    jLoading = true; jText.buffer.text = entryJ.text || ''; jLoading = false;
    jNext.sensitive = k < dayKey(new Date());
    moodBtns.forEach((b, i) => (MOODS[i] === entryJ.mood ? b.add_css_class('on') : b.remove_css_class('on')));
  }

  // ---------- sticky notes ----------
  const NOTE_COLORS = 4;
  let notes = store.get('notes', []);
  const saveNotes = () => store.set('notes', notes);
  function noteCard(n) {
    const c = box(V, ['w', 'note', `c${n.color}`], 0);
    const swatch = button('', ['swatch'], () => {
      c.remove_css_class(`c${n.color}`); n.color = (n.color + 1) % NOTE_COLORS; c.add_css_class(`c${n.color}`); saveNotes();
    });
    swatch.set_tooltip_text('Ganti warna');
    const head = box(H, ['wh'], 6, [label('CATATAN', ['wt'], { hexpand: true }), swatch,
      button('×', ['x'], () => { notes = notes.filter(o => o !== n); saveNotes(); cards.delete(c); fixed.remove(c); })]);
    c.append(head);
    c.append(textView(n.text, ['notetext'], text => { n.text = text; saveNotes(); }));
    c._head = head;
    c.set_size_request(200, 180);
    addCard(c, n, saveNotes);
  }

  // ---------- settings ----------
  const fName = new Gtk.Entry({ max_length: 24 }), fCity = new Gtk.Entry({ max_length: 40, placeholder_text: 'mis. Bandung' }), fCat = new Gtk.Entry({ max_length: 16 });
  const msgL = label('', ['muted'], { wrap: true }), gMsg = label('', ['muted'], { wrap: true });
  const field = (t, e) => box(V, [], 2, [label(t), e]);
  const dlg = card('Pengaturan', [], 420);
  // The extension reads settings.monitor from data.json and moves the room there.
  const MONITORS = [['auto', 'Otomatis'], ['laptop', 'Selalu laptop']];
  let monitorChoice = 'auto';
  const monitorBtns = MONITORS.map(([id, text]) => button(text, ['btn', 'sm'], () => { monitorChoice = id; showMonitorChoice(); }));
  const showMonitorChoice = () => monitorBtns.forEach((b, i) => (MONITORS[i][0] === monitorChoice ? b.add_css_class('on') : b.remove_css_class('on')));
  const monitorHint = label('Otomatis = pindah ke monitor saat dicolok, kembali ke laptop saat dicabut.', ['muted'], { wrap: true });
  // settings.view picks what the extension shows; Pegboard ships as the pegboard/ submodule next to app/
  const VIEWS = [['pixel', 'Kamar pixel'], ['pegboard', 'Pegboard']];
  const hasPegboard = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().resolve_relative_path('pegboard/index.html').query_exists(null);
  let viewChoice = 'pixel';
  const viewBtns = VIEWS.map(([id, text]) => button(text, ['btn', 'sm'], () => { viewChoice = id; showViewChoice(); }));
  const showViewChoice = () => viewBtns.forEach((b, i) => (VIEWS[i][0] === viewChoice ? b.add_css_class('on') : b.remove_css_class('on')));
  const viewHint = label('Pegboard = papan minimal. Kembali ke kamar pixel lewat Pengaturan Pegboard.', ['muted'], { wrap: true });
  // Google task lists to show; new tasks go to the first chosen one
  let picked = new Set();
  const gBox = new Gtk.FlowBox({ selection_mode: Gtk.SelectionMode.NONE, max_children_per_line: 2, column_spacing: 6, row_spacing: 6 });
  function showLists() {
    clear(gBox);
    const manyAccounts = new Set(gLists.map(l => l.account)).size > 1;
    for (const l of gLists) {
      const text = manyAccounts ? `${l.name} · ${l.account.split('@')[0]}` : l.name;
      const b = button(text, ['btn', 'sm', ...(picked.has(l.uid) ? ['on'] : [])], () => { picked.has(l.uid) ? picked.delete(l.uid) : picked.add(l.uid); showLists(); });
      b.set_tooltip_text(l.account);
      gBox.append(b);
    }
    const dest = gLists.find(l => picked.has(l.uid));
    gMsg.label = !gLists.length ? 'Belum ada akun Google. Tambahkan di Pengaturan GNOME → Akun Online, centang "Tugas".'
      : dest ? `Tugas baru masuk ke “${dest.name}”. Tanpa pilihan = tugas hanya di laptop.` : 'Tidak ada daftar dipilih: tugas hanya disimpan di laptop.';
  }
  [field('Nama panggilan', fName), field('Kota (untuk cuaca)', fCity), field('Nama kucing', fCat), msgL,
    field('Tampilkan ruangan di', box(H, [], 6, monitorBtns)), monitorHint,
    ...(hasPegboard ? [field('Tampilan desktop', box(H, [], 6, viewBtns)), viewHint] : []),
    label('GOOGLE TASKS', ['small-head'], { margin_top: 8 }), gBox, gMsg,
  ].forEach(w => dlg.body.append(w));
  const saveB = button('Simpan', ['btn', 'primary'], saveSettings);
  dlg.body.append(box(H, [], 8, [button('Batal', ['btn'], () => (settingsModal.visible = false)), saveB], { halign: Gtk.Align.END }));
  dlg.c.add_css_class('dialog');
  Object.assign(dlg.c, { halign: Gtk.Align.CENTER, valign: Gtk.Align.CENTER, vexpand: true });
  const settingsModal = box(V, ['modal'], 0, [dlg.c], { visible: false });
  [fName, fCity, fCat].forEach(e => e.connect('activate', saveSettings));

  function openSettings() {
    fName.text = settings.name || ''; fCity.text = settings.city || ''; fCat.text = settings.cat || 'Mochi';
    monitorChoice = settings.monitor === 'laptop' ? 'laptop' : 'auto'; showMonitorChoice();
    viewChoice = settings.view === 'pegboard' ? 'pegboard' : 'pixel'; showViewChoice();
    picked = new Set(settings.gtLists ?? []); showLists();
    msgL.label = settings.place ? `Cuaca: ${settings.place}` : 'Semua data tersimpan di laptop ini saja.';
    settingsModal.visible = true;
    fName.grab_focus();
  }
  async function saveSettings() {
    const city = fCity.text.trim();
    const next = { ...settings, name: fName.text.trim(), cat: fCat.text.trim() || 'Mochi', city, monitor: monitorChoice, view: viewChoice, gtLists: gLists.filter(l => picked.has(l.uid)).map(l => l.uid) };
    if (city && city !== settings.city) {
      msgL.label = 'Mencari kota…';
      saveB.sensitive = false;
      try {
        const j = JSON.parse(await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=id`));
        const g = j.results?.[0];
        if (!g) { msgL.label = 'Kota tidak ditemukan, coba nama lain.'; return; }
        Object.assign(next, { lat: g.latitude, lon: g.longitude, place: [g.name, g.admin1].filter(Boolean).join(', ') });
      } catch { msgL.label = 'Tidak bisa terhubung. Cek internet lalu coba lagi.'; return; } finally { saveB.sensitive = true; }
    }
    if (!city) Object.assign(next, { lat: null, lon: null, place: '' });
    settings = next;
    store.set('settings', settings);
    settingsModal.visible = false;
    tick(); fetchWeather(); syncGoogle(true);
  }

  // ---------- dock ----------
  // four small icon buttons in the bottom-right corner; names show as tooltips
  const toggleB = iconButton('view-conceal-symbolic', 'Sembunyikan widget', () => {
    fixed.visible = !fixed.visible;
    toggleB.icon_name = fixed.visible ? 'view-conceal-symbolic' : 'view-reveal-symbolic';
    toggleB.tooltip_text = fixed.visible ? 'Sembunyikan widget' : 'Tampilkan widget';
  });
  const dock = box(H, ['dock'], 6, [
    iconButton('list-add-symbolic', 'Catatan baru', () => {
      const W = roomW(), Hh = roomH();
      const n = { text: '', color: notes.length % NOTE_COLORS, x: Math.round(W * 0.42 + Math.random() * 60), y: Math.round(Hh * 0.3 + Math.random() * 60) };
      notes.push(n); saveNotes(); noteCard(n);
    }),
    toggleB,
    iconButton('view-grid-symbolic', 'Rapikan', () => layout(true)),
    iconButton('emblem-system-symbolic', 'Pengaturan', openSettings),
  ], { halign: Gtk.Align.END, valign: Gtk.Align.END, margin_bottom: 14, margin_end: 14 });

  // ---------- cat bubble ----------
  const bubble = label('', ['bubble'], { visible: false });
  fixed.put(bubble, 0, 0);
  let bubbleTimer = 0;
  function meow() {
    scene.pet(); play('meow');
    const p = scene.catPos(), [x, y] = toScreen(p.x, p.y);
    bubble.label = `${settings.cat || 'Mochi'}: meong~`;
    const [bw, bh] = size(bubble);
    fixed.move(bubble, Math.max(0, x - bw / 2), Math.max(0, y - bh));
    bubble.visible = true;
    if (bubbleTimer) GLib.source_remove(bubbleTimer);
    bubbleTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1600, () => { bubble.visible = false; bubbleTimer = 0; return GLib.SOURCE_REMOVE; });
  }

  // ---------- layout ----------
  const fixedCards = { clock: clock.c, calendar: cal.c, pomo: pom.c, todo: todo.c, journal: book };
  // Tasks and pomodoro side by side at the bottom left; clock, calendar and the journal down the right.
  function defaults() {
    const Hh = roomH(), [, clockH] = size(clock.c), [, calH] = size(cal.c), [, bookH] = size(book), floor = Hh - 62; // dock above this
    // short screens: the clock sits beside the calendar instead of above it
    const stacked = 20 + clockH + 16 + calH <= floor, calY = stacked ? 20 + clockH + 16 : 20, below = calY + calH + 16;
    return {
      clock: stacked ? { x: 30, y: 20, r: true } : { x: 30 + 330 + 16, y: 20, r: true },
      calendar: { x: 30, y: calY, r: true },
      todo: { x: 24, y: 38, b: true },
      pomo: { x: 360, y: 38, b: true },
      // under the calendar when it clears the dock, else on the floor left of the calendar
      journal: below + bookH <= floor ? { x: 92, y: below, r: true } : { x: 30 + 330 + 32, y: 70, r: true, b: true },
    };
  }
  function layout(reset) {
    if (!roomH()) return;
    const def = defaults();
    for (const [id, w] of Object.entries(fixedCards)) {
      if (reset || !pos[id]) pos[id] = def[id];
      if (!cards.has(w)) addCard(w, pos[id], () => store.set('pos', pos));
      else { cards.set(w, pos[id]); place(w); }
    }
    store.set('pos', pos);
    placeAll();
  }

  // ---------- ticking ----------
  let lastMinute = -1, lastDay = '';
  function tick() {
    const now = new Date(), h = now.getHours();
    timeL.label = `${pad(h)}${now.getSeconds() % 2 ? ' ' : ':'}${pad(now.getMinutes())}`;
    greetL.label = `Selamat ${phaseOf(h)}, ${settings.name || 'teman'}!`;
    bookName.label = settings.name || '';
    bookName.visible = !!settings.name;
    plateText.margin_top = PLATE.y * S + (settings.name ? 2 : 12);
    if (now.getMinutes() !== lastMinute) { lastMinute = now.getMinutes(); applyEnv(); renderAgenda(); }
    if (dayKey(now) !== lastDay) {
      if (selDay === lastDay) selDay = dayKey(now); // the agenda follows "today" past midnight
      lastDay = dayKey(now);
      renderTodos(); // "besok" becomes "hari ini"
      dateL.label = fmtDate.format(now);
      if (pomo.day !== lastDay) Object.assign(pomo, { day: lastDay, count: 0 });
      renderCal();
    }
    tickPomo();
    placeAll(); // bottom/right-anchored cards follow their own height changes
  }

  notes.forEach(noteCard);
  renderTodos();
  loadEvents(true);
  tick();
  fetchWeather();
  loadHolidays();
  syncGoogle(true);
  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => { tick(); return GLib.SOURCE_CONTINUE; });
  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 2 * 60, () => { syncGoogle(true); return GLib.SOURCE_CONTINUE; });
  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 10 * 60, () => { loadEvents(true); return GLib.SOURCE_CONTINUE; });
  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 15 * 60, () => { fetchWeather(); return GLib.SOURCE_CONTINUE; });

  return {
    fixed, dock, modals: [journalModal, settingsModal],
    meow,
    // the Fixed has no size until it is allocated; main.js calls this on every resize
    resized() { if (!cards.size || [...Object.values(fixedCards)].some(w => !cards.has(w))) layout(false); else placeAll(); },
    closeModals() { journalModal.visible = false; settingsModal.visible = false; },
    firstRun() { if (!settings.name) openSettings(); },
  };
}
