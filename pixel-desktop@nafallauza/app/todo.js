// To-do card: Google Tasks lists picked in Settings (through GNOME Online Accounts) plus tasks kept only on this laptop.
import Gtk from 'gi://Gtk?version=4.0';
import Pango from 'gi://Pango';
import { store } from './store.js';
import * as Google from './google.js';
import { dueText } from './when.js';
import { H, V, box, label, button, clear, dayKey, keyDate, fShort, fLong, pickDate } from './util.js';

const WEEK = 7 * 864e5;
const settings = () => store.get('settings', {});

export function createTodo() {
  // older versions kept { text, status: 'belum'|'proses'|'selesai', due }; now { id, text, due, done: ms|0 }
  let todos = store.get('todos', []).map((t, i) => t.id ? t : { id: Date.now() + i, text: t.text, due: t.due ?? null, done: t.status === 'selesai' ? 1 : 0 })
    .filter(t => !t.done || Date.now() - t.done < WEEK); // a week of finished tasks for "undo"
  const saveTodos = () => { store.set('todos', todos); render(); };
  let gLists = [], gTasks = [], failed = false;
  const chosen = () => gLists.filter(l => (settings().gtLists ?? []).includes(l.uid)).map(l => l.uid);

  const leftL = label('', ['muted']);
  const list = box(V);
  const scroller = new Gtk.ScrolledWindow({ child: list, vexpand: true, hscrollbar_policy: Gtk.PolicyType.NEVER, vscrollbar_policy: Gtk.PolicyType.EXTERNAL });
  const doneList = box(V);
  const doneWrap = box(V, ['donewrap'], 0, [label('Selesai hari ini', ['muted', 'small']), doneList], { visible: false });

  const entry = new Gtk.Entry({ placeholder_text: 'Tugas baru…', hexpand: true, max_length: 90 });
  let newDue = null;
  const dueL = label('', ['small'], { visible: false });
  const dueB = new Gtk.Button({ css_classes: ['icon'], tooltip_text: 'Deadline', child: box(H, [], 4, [new Gtk.Image({ icon_name: 'x-office-calendar-symbolic' }), dueL]) });
  dueB.connect('clicked', () => pickDate(dueB, newDue, d => { newDue = d; render(); entry.grab_focus(); }));
  entry.connect('activate', () => {
    const text = entry.text.trim();
    if (!text) return;
    const due = newDue, dest = chosen()[0];
    entry.text = '';
    newDue = null;
    if (dest) {
      gTasks.unshift({ uid: null, list: dest, name: text, done: false, due }); // shown until the sync returns the real task
      render();
      remote(Google.add(dest, text, due));
    } else { todos.push({ id: Date.now(), text, due, done: 0 }); saveTodos(); }
  });

  const widget = box(V, ['card', 'todo'], 0, [
    box(H, ['head'], 8, [label('To-do', ['h2'], { hexpand: true }), leftL]),
    scroller, doneWrap,
    box(H, ['add'], 6, [entry, dueB]),
  ], { overflow: Gtk.Overflow.HIDDEN });

  // Every Google change shows right away, is written through GNOME, then confirmed by a fresh read.
  async function remote(promise) {
    try { await promise; failed = false; } catch (e) { failed = true; console.error('pixel-desktop: google tasks', e.message); }
    sync();
  }
  async function sync(pull = false) {
    try { gLists = await Google.lists(); } catch { gLists = []; }
    if (settings().gtLists === undefined && gLists.length) store.set('settings', { ...settings(), gtLists: [gLists[0].uid] });
    const ids = chosen();
    try {
      if (pull) await Promise.all(ids.map(id => Google.refresh(id).catch(() => {})));
      gTasks = (await Promise.all(ids.map(id => Google.tasks(id)))).flat().sort((a, b) => a.created - b.created);
    } catch (e) { console.error('pixel-desktop: google tasks', e.message); }
    render();
  }

  const items = () => [
    ...gTasks.map(g => ({ text: g.name, due: g.due, done: g.done ? g.completedAt || 1 : 0, g })),
    ...todos.map(t => ({ text: t.text, due: t.due, done: t.done, local: t })),
  ];
  function toggle(i) {
    if (i.local) { i.local.done = i.local.done ? 0 : Date.now(); return saveTodos(); }
    if (!i.g.uid) return;
    i.g.done = !i.g.done;
    i.g.completedAt = i.g.done ? Date.now() : 0;
    render();
    remote(Google.setDone(i.g, i.g.done));
  }
  function setDue(i, due) {
    if (i.local) { i.local.due = due; return saveTodos(); }
    if (!i.g.uid) return;
    i.g.due = due;
    render();
    remote(Google.setDue(i.g, due));
  }
  function remove(i) {
    if (i.local) { todos = todos.filter(t => t !== i.local); return saveTodos(); }
    if (!i.g.uid) return;
    gTasks = gTasks.filter(t => t !== i.g);
    render();
    remote(Google.remove(i.g));
  }

  function row(i, today) {
    const check = new Gtk.Button({ css_classes: ['box'], valign: Gtk.Align.CENTER, tooltip_text: i.done ? 'Tandai belum selesai' : 'Tandai selesai' });
    check.connect('clicked', () => toggle(i));
    let due = null;
    if (!i.done) {
      const d = i.due && dueText(i.due, today, fShort.format(keyDate(i.due)));
      due = d
        ? button(d.text, ['tag', d.late && 'late', d.soon && 'soon'].filter(Boolean), () => pickDate(due, i.due, k => setDue(i, k)), { tooltip_text: `Deadline ${fLong.format(keyDate(i.due))} · klik untuk ganti` })
        : new Gtk.Button({ icon_name: 'x-office-calendar-symbolic', css_classes: ['del'], valign: Gtk.Align.CENTER, tooltip_text: 'Atur deadline' });
      if (!d) due.connect('clicked', () => pickDate(due, null, k => setDue(i, k)));
    }
    const tip = i.g ? (l => l && `Google Tasks · ${l.name}`)(gLists.find(l => l.uid === i.g.list)) : null;
    return box(H, ['row'], 8, [
      check,
      label(i.text, ['txt'], { hexpand: true, wrap: true, wrap_mode: Pango.WrapMode.WORD_CHAR, tooltip_text: tip }),
      due,
      button('×', ['del'], () => remove(i), { tooltip_text: `Hapus ${i.text}` }),
    ]);
  }

  function render() {
    const today = dayKey(new Date()), all = items();
    const open = all.filter(i => !i.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    const done = all.filter(i => i.done > 1 && dayKey(new Date(i.done)) === today);
    clear(list); clear(doneList);
    open.forEach(i => list.append(row(i, today)));
    if (!open.length) list.append(label('Belum ada tugas. Tulis di bawah.', ['muted', 'empty']));
    // shortcut: the done list shows the last 5; scroll it if people finish more in a day
    done.slice(-5).forEach(i => doneList.append(row(i, today)));
    doneWrap.visible = done.length > 0;
    leftL.label = failed ? 'Gagal simpan ke Google' : open.length ? `${open.length} tersisa` : '';
    dueL.label = newDue ? dueText(newDue, today, fShort.format(keyDate(newDue))).text : '';
    dueL.visible = !!newDue;
  }

  render();
  return { widget, render, sync, lists: () => gLists };
}
