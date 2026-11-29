// Google Tasks and Calendar through GNOME Online Accounts: evolution-data-server already syncs the account,
// so there is no token or Google Cloud project to set up here.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import EDS from 'gi://EDataServer?version=1.2';
import ECal from 'gi://ECal?version=2.0';
import ICal from 'gi://ICalGLib?version=3.0';

Gio._promisify(EDS.SourceRegistry, 'new', 'new_finish');
Gio._promisify(ECal.Client, 'connect', 'connect_finish');
Gio._promisify(ECal.Client.prototype, 'get_object_list_as_comps', 'get_object_list_as_comps_finish');
Gio._promisify(ECal.Client.prototype, 'create_object', 'create_object_finish');
Gio._promisify(ECal.Client.prototype, 'modify_object', 'modify_object_finish');
Gio._promisify(ECal.Client.prototype, 'remove_object', 'remove_object_finish');
Gio._promisify(EDS.Client.prototype, 'refresh', 'refresh_finish');

const { NEEDSACTION, COMPLETED } = ICal.PropertyStatus;
const UTC = ICal.Timezone.get_utc_timezone();
let registry = null;
const clients = new Map();

async function client(uid, type = ECal.ClientSourceType.TASKS) {
  let c = clients.get(uid);
  if (c) return c;
  registry ??= await EDS.SourceRegistry.new(null);
  const source = registry.ref_source(uid);
  if (!source) throw new Error(`source ${uid} not found`);
  c = await ECal.Client.connect(source, type, 30, null);
  clients.set(uid, c);
  return c;
}

// 'YYYY-MM-DD' <-> date-only ICal.Time (Google Tasks keeps a due date without a time)
const dateKey = t => `${t.get_year()}-${String(t.get_month()).padStart(2, '0')}-${String(t.get_day()).padStart(2, '0')}`;
function dateTime(key) {
  const [y, m, d] = key.split('-').map(Number), t = ICal.Time.new_null_time();
  t.set_date(y, m, d);
  t.set_is_date(true);
  return t;
}

// Google task lists from the accounts in GNOME Settings → Online Accounts.
export async function lists() {
  registry ??= await EDS.SourceRegistry.new(null);
  return registry.list_sources(EDS.SOURCE_EXTENSION_TASK_LIST)
    .filter(s => s.get_enabled() && s.get_extension(EDS.SOURCE_EXTENSION_TASK_LIST).get_backend_name() === 'gtasks')
    .map(s => ({ uid: s.get_uid(), name: s.get_display_name(), account: registry.ref_source(s.get_parent())?.get_display_name() ?? '' }));
}

export async function tasks(listUid) {
  const c = await client(listUid);
  // the promisified call returns [ok, comps] or [comps] depending on the backend; take whichever array holds components
  const r = await c.get_object_list_as_comps('#t', null);
  const comps = [r, ...(Array.isArray(r) ? r : [])].find(x => Array.isArray(x) && x.every(i => i instanceof ECal.Component)) ?? [];
  return comps.map(comp => ({
    uid: comp.get_uid(),
    list: listUid,
    name: comp.get_summary()?.get_value() ?? '',
    done: comp.get_status() === COMPLETED,
    completedAt: (comp.get_completed()?.as_timet() ?? 0) * 1000,
    created: comp.get_created()?.as_timet() ?? 0,
    due: (t => t ? dateKey(t) : null)(comp.get_due()?.get_value()),
    comp,
  }));
}

export async function add(listUid, text, due = null) {
  const ical = ICal.Component.new_vtodo();
  ical.set_uid(GLib.uuid_string_random());
  ical.set_summary(text);
  ical.set_status(NEEDSACTION);
  if (due) ical.set_due(dateTime(due));
  await (await client(listUid)).create_object(ical, ECal.OperationFlags.NONE, null);
}

async function modify(task, change) {
  const comp = task.comp.clone();
  change(comp);
  await (await client(task.list)).modify_object(comp.get_icalcomponent(), ECal.ObjModType.THIS, ECal.OperationFlags.NONE, null);
}

export const setDone = (task, done) => modify(task, comp => {
  comp.set_status(done ? COMPLETED : NEEDSACTION);
  comp.set_completed(done ? ICal.Time.new_current_with_zone(UTC) : null);
  comp.set_percent_complete(done ? 100 : 0);
});

export const setDue = (task, due) => modify(task, comp => comp.set_due(due ? ECal.ComponentDateTime.new(dateTime(due), null) : null));

// Asks evolution-data-server to pull fresh data from Google now instead of on its own schedule.
export async function refresh(uid, isCalendar = false) {
  await (await client(uid, isCalendar ? ECal.ClientSourceType.EVENTS : ECal.ClientSourceType.TASKS)).refresh(null);
}

// Only used by the test script to clean up after itself.
export async function remove(task) {
  await (await client(task.list)).remove_object(task.uid, null, ECal.ObjModType.THIS, ECal.OperationFlags.NONE, null);
}

// ---------- calendar ----------
// Every Google calendar except the holiday ones (holidays come from the public ICS already).
// The primary calendar is the one named after the account; new events go there unless another is chosen.
export async function calendars() {
  registry ??= await EDS.SourceRegistry.new(null);
  return registry.list_sources(EDS.SOURCE_EXTENSION_CALENDAR)
    .filter(s => s.get_enabled() && s.get_extension(EDS.SOURCE_EXTENSION_CALENDAR).get_backend_name() === 'caldav' && !/libur|holiday/i.test(s.get_display_name()))
    .map(s => {
      const account = registry.ref_source(s.get_parent())?.get_display_name() ?? '';
      return { uid: s.get_uid(), name: s.get_display_name(), color: s.get_extension(EDS.SOURCE_EXTENSION_CALENDAR).get_color(), primary: s.get_display_name() === account };
    })
    .sort((a, b) => b.primary - a.primary || a.name.localeCompare(b.name));
}

/** Events between two Dates, recurring ones expanded: [{cal, title, start: Date, end: Date, allDay}] */
export async function events(uids, from, to) {
  const out = [];
  const toDate = t => t.is_date() ? new Date(t.get_year(), t.get_month() - 1, t.get_day()) : new Date(t.as_timet_with_zone(t.get_timezone() ?? UTC) * 1000);
  for (const uid of uids) {
    const c = await client(uid, ECal.ClientSourceType.EVENTS).catch(() => null);
    // shortcut: the sync call blocks ~200 ms for 6 weeks of ~25 calendars; fine every few minutes, go async if it stutters
    c?.generate_instances_sync(Math.floor(from / 1000), Math.floor(to / 1000), null, (comp, st, en) => {
      out.push({ cal: uid, title: comp.get_summary() ?? '', start: toDate(st), end: toDate(en), allDay: st.is_date() });
      return true;
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** start/end are Dates; allDay uses only their dates (end exclusive). */
export async function addEvent(calUid, title, start, end, allDay) {
  const ical = ICal.Component.new_vevent();
  ical.set_uid(GLib.uuid_string_random());
  ical.set_summary(title);
  const at = d => allDay ? dateTime(`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`) : ICal.Time.new_from_timet_with_zone(Math.floor(d / 1000), 0, UTC);
  ical.set_dtstart(at(start));
  ical.set_dtend(at(end));
  const r = await (await client(calUid, ECal.ClientSourceType.EVENTS)).create_object(ical, ECal.OperationFlags.NONE, null);
  return Array.isArray(r) ? r.at(-1) : r; // promisified out-param: [ok, uid] or uid
}

// Only used by the test script to clean up after itself.
export async function removeEvent(calUid, uid) {
  await (await client(calUid, ECal.ClientSourceType.EVENTS)).remove_object(uid, null, ECal.ObjModType.ALL, ECal.OperationFlags.NONE, null);
}
