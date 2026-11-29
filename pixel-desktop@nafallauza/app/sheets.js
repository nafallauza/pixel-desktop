// Journal and settings: sheets shown over the board inside the same window (the desktop window can't own normal dialogs).
import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';
import Pango from 'gi://Pango';
import { store } from './store.js';
import { H, V, box, label, button, clear, dayKey, addDays, fLong, getJson } from './util.js';

const QUESTIONS = [
  'Apa satu hal kecil yang bikin kamu senyum hari ini?', 'Apa yang ingin kamu selesaikan sebelum tidur?',
  'Siapa yang ingin kamu ucapkan terima kasih hari ini?', 'Apa yang paling bikin capek hari ini, dan kenapa?',
  'Kalau hari ini diberi judul, judulnya apa?', 'Apa hal baru yang kamu pelajari hari ini?',
  'Apa yang bisa kamu lepaskan supaya besok lebih ringan?', 'Momen apa yang ingin kamu ingat dari hari ini?',
  'Apa satu hal yang kamu banggakan dari dirimu hari ini?', 'Apa yang membuatmu merasa tenang hari ini?',
];
export const DEFAULT_ACCENT = '#c98f2e';
const MODES = [['auto', 'Ikut sistem'], ['light', 'Terang'], ['dark', 'Gelap']];
const SCREENS = [['auto', 'Otomatis: monitor luar kalau tersambung'], ['laptop', 'Selalu di laptop']];

export async function geocode(city) {
  const j = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=id`);
  const g = j.results?.[0];
  return g && { lat: g.latitude, lon: g.longitude, place: [g.name, g.admin1].filter(Boolean).join(', ') };
}

/** googleLists: () => [{uid, name, account}]; onSaved: called after settings change */
export function createSheets({ googleLists, onSaved }) {
  const sheet = box(V, ['sheet'], 0, [], { halign: Gtk.Align.CENTER, valign: Gtk.Align.CENTER, vexpand: true });
  const layer = box(V, ['backdrop'], 0, [sheet], { visible: false, hexpand: true, vexpand: true });
  // a press on the dimmed area outside the sheet closes it
  const outside = new Gtk.GestureClick();
  outside.connect('pressed', (_g, _n, x, y) => { if (layer.pick(x, y, Gtk.PickFlags.DEFAULT) === layer) close(); });
  layer.add_controller(outside);
  let onClose = null;
  function show(kids, closing = null) {
    clear(sheet);
    kids.forEach(k => sheet.append(k));
    onClose = closing;
    layer.visible = true;
  }
  function close() { layer.visible = false; onClose?.(); onClose = null; }
  const footer = (...kids) => box(H, ['footer'], 8, kids, { halign: Gtk.Align.FILL });

  // ---------- journal ----------
  const journal = store.get('journal', {}); // { 'YYYY-MM-DD': text } (older entries: { mood, text })
  const textOf = v => (typeof v === 'string' ? v : v?.text ?? '');
  let jDay = new Date();
  const jDate = label('', ['title'], { hexpand: true, xalign: 0.5 });
  const jQuestion = label('', ['question'], { wrap: true, wrap_mode: Pango.WrapMode.WORD_CHAR });
  const jText = new Gtk.TextView({ wrap_mode: Gtk.WrapMode.WORD_CHAR, vexpand: true, top_margin: 2, bottom_margin: 2 });
  const jScroll = new Gtk.ScrolledWindow({ child: jText, css_classes: ['jtext'], hscrollbar_policy: Gtk.PolicyType.NEVER });
  const jNext = button('›', ['icon', 'sm'], () => { jDay = addDays(jDay, 1); renderJournal(); }, { tooltip_text: 'Hari berikutnya' });
  let loading = false;
  jText.buffer.connect('changed', () => {
    if (loading) return;
    const k = dayKey(jDay), v = jText.buffer.text;
    if (v) journal[k] = v; else delete journal[k];
    store.set('journal', journal);
  });
  function renderJournal() {
    const k = dayKey(jDay), doy = Math.floor((jDay - new Date(jDay.getFullYear(), 0, 0)) / 864e5);
    jDate.label = fLong.format(jDay);
    jQuestion.label = QUESTIONS[doy % QUESTIONS.length];
    loading = true; jText.buffer.text = textOf(journal[k]); loading = false;
    jNext.sensitive = k < dayKey(new Date());
  }
  const journalKids = [
    box(H, ['head'], 6, [button('‹', ['icon', 'sm'], () => { jDay = addDays(jDay, -1); renderJournal(); }, { tooltip_text: 'Hari sebelumnya' }), jDate, jNext]),
    jQuestion, jScroll,
    footer(label('Tersimpan otomatis di komputer ini', ['muted', 'small'], { hexpand: true }), button('Tutup', ['btn'], close)),
  ];
  function openJournal() {
    jDay = new Date();
    renderJournal();
    show(journalKids);
    jText.grab_focus();
  }

  // ---------- settings ----------
  const field = (text, widget) => box(V, ['field'], 0, [label(text), widget]);
  const nameE = new Gtk.Entry({ max_length: 24, placeholder_text: 'Nama di sampul jurnal' });
  const cityE = new Gtk.Entry({ max_length: 40, placeholder_text: 'Yogyakarta' });
  const listsBox = box(V, [], 4);
  const holidaysC = new Gtk.CheckButton({ label: 'Tampilkan libur nasional Indonesia' });
  const modeD = Gtk.DropDown.new_from_strings(MODES.map(m => m[1]));
  modeD.hexpand = true;
  const accentB = new Gtk.ColorDialogButton({ dialog: new Gtk.ColorDialog({ with_alpha: false, title: 'Warna aksen' }), valign: Gtk.Align.END });
  const screenD = Gtk.DropDown.new_from_strings(SCREENS.map(m => m[1]));
  const errorL = label('', ['error', 'small'], { wrap: true });
  const saveB = button('Simpan', ['btn', 'primary'], save);
  let listChecks = [];
  const settingsKids = [
    label('Pengaturan', ['title', 'head']),
    field('Nama', nameE),
    field('Kota untuk cuaca', cityE),
    field('Google Tasks yang ditampilkan', listsBox),
    box(V, ['field'], 0, [holidaysC]),
    box(H, ['field'], 16, [box(V, [], 0, [label('Tampilan'), modeD], { hexpand: true }), box(V, [], 0, [label('Warna aksen'), accentB])]),
    field('Layar', screenD),
    errorL,
    footer(box(H, [], 0, [], { hexpand: true }), button('Batal', ['btn'], close), saveB),
  ];

  function openSettings() {
    const s = store.get('settings', {});
    nameE.text = s.name ?? ''; cityE.text = s.city ?? '';
    holidaysC.active = s.holidays !== false;
    modeD.selected = Math.max(0, MODES.findIndex(m => m[0] === s.mode));
    screenD.selected = s.monitor === 'laptop' ? 1 : 0;
    const rgba = new Gdk.RGBA(); rgba.parse(s.accent || DEFAULT_ACCENT); accentB.rgba = rgba;
    clear(listsBox);
    const lists = googleLists();
    listChecks = lists.map(l => new Gtk.CheckButton({ label: lists.filter(o => o.name === l.name).length > 1 ? `${l.name} (${l.account})` : l.name, active: (s.gtLists ?? []).includes(l.uid) }));
    listChecks.forEach(c => listsBox.append(c));
    if (!lists.length) listsBox.append(label('Belum ada akun Google. Tambahkan di Pengaturan GNOME → Akun Online.', ['muted', 'small'], { wrap: true }));
    errorL.label = '';
    show(settingsKids);
    nameE.grab_focus();
  }

  async function save() {
    const s = store.get('settings', {}), lists = googleLists(), c = accentB.rgba;
    const hex = v => Math.round(v * 255).toString(16).padStart(2, '0');
    const next = {
      ...s, name: nameE.text.trim(), city: cityE.text.trim(), holidays: holidaysC.active,
      mode: MODES[modeD.selected][0], monitor: SCREENS[screenD.selected][0], accent: `#${hex(c.red)}${hex(c.green)}${hex(c.blue)}`,
      gtLists: lists.length ? lists.filter((_l, i) => listChecks[i]?.active).map(l => l.uid) : s.gtLists,
    };
    if (next.city && next.city !== s.city) {
      saveB.sensitive = false;
      try {
        const g = await geocode(next.city);
        if (!g) { errorL.label = 'Kota tidak ditemukan. Coba nama lain.'; return; }
        Object.assign(next, g);
      } catch { errorL.label = 'Tidak bisa mencari kota. Cek internet lalu coba lagi.'; return; } finally { saveB.sensitive = true; }
    }
    if (!next.city) Object.assign(next, { lat: null, lon: null, place: '' });
    store.set('settings', next);
    close();
    onSaved();
  }

  // the sheet is at most 34rem wide and leaves a margin on small screens
  function resize(w, rem) {
    sheet.set_size_request(Math.min(34 * rem, w * 0.92), -1);
    jScroll.set_size_request(-1, 12 * rem);
  }

  return { layer, openJournal, openSettings, close, resize, isOpen: () => layer.visible };
}
