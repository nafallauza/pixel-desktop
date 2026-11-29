// Small GTK and date helpers shared by the board's cards.
import Gtk from 'gi://Gtk?version=4.0';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Soup from 'gi://Soup?version=3.0';

export const H = Gtk.Orientation.HORIZONTAL, V = Gtk.Orientation.VERTICAL;
export const pad = n => String(n).padStart(2, '0');
export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const keyDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fmt = o => new Intl.DateTimeFormat('id-ID', o);
export const fLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const fShort = fmt({ day: 'numeric', month: 'short' });
export const fMonth = fmt({ month: 'long' });

export const label = (text = '', css = [], props = {}) => new Gtk.Label({ label: String(text), css_classes: css, xalign: 0, ...props });
export function box(orientation, css = [], spacing = 0, kids = [], props = {}) {
  const b = new Gtk.Box({ orientation, spacing, css_classes: css, ...props });
  kids.forEach(k => k && b.append(k));
  return b;
}
export function button(text, css, onClick, props = {}) {
  const b = new Gtk.Button({ label: text, css_classes: css, valign: Gtk.Align.CENTER, ...props });
  b.connect('clicked', onClick);
  return b;
}
export function iconButton(icon, tip, onClick, css = []) {
  const b = new Gtk.Button({ icon_name: icon, tooltip_text: tip, css_classes: ['icon', ...css], valign: Gtk.Align.CENTER });
  b.connect('clicked', onClick);
  return b;
}
export const clear = b => { let c; while ((c = b.get_first_child())) b.remove(c); };
export const later = (ms, fn) => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { fn(); return GLib.SOURCE_REMOVE; });

Gio._promisify(Soup.Session.prototype, 'send_and_read_async');
const http = new Soup.Session({ timeout: 20, user_agent: 'PixelDesktop/2.0' });
export async function getText(url) {
  const msg = Soup.Message.new('GET', url);
  const bytes = await http.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, null);
  if (msg.get_status() !== 200) throw new Error(`HTTP ${msg.get_status()}`);
  return new TextDecoder().decode(bytes.get_data());
}
export const getJson = async url => JSON.parse(await getText(url));

// Calendar popover for a deadline; onPick gets 'YYYY-MM-DD', or null for "Hapus".
export function pickDate(anchor, current, onPick) {
  const cal = new Gtk.Calendar();
  if (current) { const d = keyDate(current); cal.select_day(GLib.DateTime.new_local(d.getFullYear(), d.getMonth() + 1, d.getDate(), 0, 0, 0)); }
  const pop = new Gtk.Popover({ has_arrow: false, css_classes: ['picker'] });
  let picked;
  const done = key => { picked = key; pop.popdown(); };
  const inDays = n => dayKey(addDays(new Date(), n));
  pop.child = box(V, [], 6, [cal, box(H, [], 6, [
    button('Hari ini', ['btn'], () => done(inDays(0))), button('Besok', ['btn'], () => done(inDays(1))),
    current && button('Hapus', ['btn'], () => done(null)),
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
  pop.connect('closed', () => later(0, () => {
    pop.unparent();
    if (picked !== undefined) onPick(picked);
  }));
  pop.popup();
}
