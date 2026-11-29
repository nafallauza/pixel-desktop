// Google's public Indonesian holiday calendar: national holidays + cuti bersama.
// Entries whose description starts with "Perayaan" are observances, not days off.
export function parseIcs(txt) {
  const map = {};
  let ev = null;
  for (const line of txt.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (line === 'BEGIN:VEVENT') ev = {};
    else if (line === 'END:VEVENT') {
      if (ev && ev.date && ev.name && !/^Perayaan/.test(ev.desc || '')) (map[ev.date] ||= []).push(ev.name);
      ev = null;
    } else if (ev) {
      const i = line.indexOf(':');
      const key = line.slice(0, i).split(';')[0], val = line.slice(i + 1);
      if (key === 'DTSTART') ev.date = `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`;
      else if (key === 'SUMMARY') ev.name = val.replace(/\\([,;\\])/g, '$1');
      else if (key === 'DESCRIPTION') ev.desc = val;
    }
  }
  return map;
}
