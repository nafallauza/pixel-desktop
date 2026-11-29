// Calendar card: month grid with Indonesian holidays, and the selected day's agenda from Google Calendar (GNOME Online Accounts).
import Gtk from 'gi://Gtk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { store } from './store.js';
import * as Google from './google.js';
import { parseIcs } from './ics.js';
import { H, V, box, label, button, clear, dayKey, keyDate, addDays, hm, fLong, fMonth, getText } from './util.js';

const ICS = 'https://calendar.google.com/calendar/ical/id.indonesian%23holiday%40group.v.calendar.google.com/public/basic.ics';
const MAX = 5;

export function createCal() {
  let month = new Date(); month.setDate(1);
  let selected = dayKey(new Date());
  let holidays = store.get('holidays', { at: 0, map: {} });
  let calList = [], events = [], loadedRange = '';
  const holidaysOn = k => (store.get('settings', {}).holidays !== false && holidays.map[k]) || [];

  const monthL = label('', ['h2']), yearL = label('', ['h2', 'muted']);
  const shift = n => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); render(); };
  const head = box(H, ['head'], 6, [
    box(H, [], 6, [monthL, yearL], { hexpand: true }),
    button('‹', ['icon', 'sm'], () => shift(-1), { tooltip_text: 'Bulan sebelumnya' }),
    button('›', ['icon', 'sm'], () => shift(1), { tooltip_text: 'Bulan berikutnya' }),
  ]);
  const grid = new Gtk.Grid({ column_homogeneous: true, row_spacing: 2, column_spacing: 2, css_classes: ['grid'] });
  ['S', 'S', 'R', 'K', 'J', 'S', 'M'].forEach((d, i) => grid.attach(label(d, ['dow'], { xalign: 0.5 }), i, 0, 1, 1));
  const cells = Array.from({ length: 42 }, (_, i) => {
    const num = label('', [], { xalign: 0.5 });
    const b = new Gtk.Button({ child: box(V, [], 0, [num, new Gtk.Box({ css_classes: ['dot'], halign: Gtk.Align.CENTER })]) });
    b._num = num;
    b.connect('clicked', () => { selected = b._key; render(); });
    grid.attach(b, i % 7, 1 + Math.floor(i / 7), 1, 1);
    return b;
  });
  const agendaH = label('', ['muted', 'small'], { ellipsize: 3 });
  const agenda = box(V, [], 2);
  const widget = box(V, ['card', 'cal'], 0, [head, grid, box(V, ['agenda'], 4, [agendaH, agenda], { vexpand: true })], { overflow: Gtk.Overflow.HIDDEN });

  const gridStart = () => addDays(month, -((month.getDay() + 6) % 7));
  function render() {
    const start = gridStart(), today = dayKey(new Date());
    monthL.label = fMonth.format(month);
    yearL.label = String(month.getFullYear());
    cells.forEach((b, i) => {
      const d = addDays(start, i), k = dayKey(d), hol = holidaysOn(k);
      b._key = k;
      b._num.label = String(d.getDate());
      b.css_classes = [d.getMonth() !== month.getMonth() && 'off', k === today && 'today', k === selected && 'sel', hol.length && 'hol'].filter(Boolean);
      b.tooltip_text = [fLong.format(d), ...hol].join(' · ');
    });
    if (loadedRange !== selected) load();
    renderAgenda();
  }

  function renderAgenda() {
    const now = new Date(), day = keyDate(selected), next = addDays(day, 1), isToday = selected === dayKey(now);
    agendaH.label = `${isToday ? 'Hari ini · ' : ''}${fLong.format(day)}`;
    // today: hide what already ended
    const evs = events.filter(e => e.start < next && (e.end > day || +e.start === +day) && (!isToday || e.allDay || e.end > now));
    const rows = [
      ...holidaysOn(selected).map(n => ({ t: 'Libur', title: n, tip: n })),
      ...evs.map(e => {
        const c = calList.find(x => x.uid === e.cal);
        return { t: e.allDay ? 'Sehari' : hm(e.start), title: e.title || '(tanpa judul)', color: c?.color, now: !e.allDay && e.start <= now,
          tip: `${e.allDay ? 'Seharian' : `${hm(e.start)}–${hm(e.end)}`} · ${e.title} (${c?.name ?? ''})` };
      }),
    ];
    clear(agenda);
    const shown = rows.length > MAX ? rows.slice(0, MAX - 1) : rows;
    for (const r of shown) {
      const dot = label('', [], { valign: Gtk.Align.CENTER });
      if (/^#[0-9a-f]{6}$/i.test(r.color ?? '')) dot.set_markup(`<span foreground="${r.color}">●</span>`);
      agenda.append(box(H, ['ev', r.now && 'now'].filter(Boolean), 8, [label(r.t, ['t']), r.color && dot, label(r.title, [], { hexpand: true, ellipsize: 3 })], { tooltip_text: r.tip }));
    }
    if (rows.length > MAX) agenda.append(label(`+${rows.length - shown.length} lagi`, ['muted', 'ev'], { tooltip_text: rows.slice(MAX - 1).map(r => r.tip).join('\n') }));
    if (rows.length) return;
    if (!calList.length) {
      agenda.append(button('Sambungkan Google Calendar', ['link'], () => {
        try { Gio.Subprocess.new(['gnome-control-center', 'online-accounts'], Gio.SubprocessFlags.NONE); } catch { /* no GNOME Settings */ }
      }, { halign: Gtk.Align.START, tooltip_text: 'Pengaturan GNOME → Akun Online' }));
    } else agenda.append(label(isToday ? 'Tidak ada jadwal lagi hari ini.' : 'Tidak ada jadwal.', ['muted', 'ev']));
  }

  // Google Calendar events of the selected day only (the grid shows no event marks); pull = ask Google for fresh data first.
  // Loading the whole 6-week grid from ~25 calendars kept ~70 MB more in memory.
  async function load(pull = false) {
    const key = selected, start = keyDate(key);
    loadedRange = key;
    try {
      calList = await Google.calendars();
      if (pull) {
        await Promise.all(calList.map(c => Google.refresh(c.uid, true).catch(() => {})));
        // the refresh only starts the download; read again once it has had time to land
        GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 30, () => { if (loadedRange === key) load(); return GLib.SOURCE_REMOVE; });
      }
      const evs = await Google.events(calList.map(c => c.uid), start, addDays(start, 1));
      if (loadedRange !== key) return; // another day was picked meanwhile; that load renders
      events = evs;
    } catch (e) { console.error('pixel-desktop: calendar', e.message); }
    renderAgenda();
  }

  async function loadHolidays() {
    if (Date.now() - holidays.at < 7 * 864e5) return;
    try {
      const map = parseIcs(await getText(ICS));
      if (Object.keys(map).length) { holidays = { at: Date.now(), map }; store.set('holidays', holidays); render(); }
    } catch { /* offline: keep the cached copy */ }
  }

  // called every minute; a new day moves "today" and the selection with it
  let lastDay = dayKey(new Date());
  function minute() {
    const today = dayKey(new Date());
    if (today !== lastDay) {
      if (selected === lastDay) selected = today;
      lastDay = today;
      month = keyDate(today); month.setDate(1);
      render();
    } else renderAgenda();
  }

  render();
  loadHolidays();
  return { widget, render, refresh: () => { loadHolidays(); return load(true); }, minute };
}
