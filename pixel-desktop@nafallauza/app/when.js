// Small date helpers shared by the calendar and to-do cards (plain JS so node can test them).

/** "9", "09:30", "9.30-11", "13:00 - 14:15" -> { start: [h, m], end: [h, m] | null }; "" -> null (all day); bad input -> undefined */
export function parseTime(text) {
  const s = text.trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?(?:\s*-\s*(\d{1,2})(?:[:.](\d{2}))?)?$/);
  if (!m) return undefined;
  const start = [+m[1], +(m[2] ?? 0)], end = m[3] ? [+m[3], +(m[4] ?? 0)] : null;
  const valid = ([h, mi]) => h < 24 && mi < 60;
  if (!valid(start) || (end && (!valid(end) || end[0] * 60 + end[1] <= start[0] * 60 + start[1]))) return undefined;
  return { start, end };
}

/** Days from today ('YYYY-MM-DD') to a due date ('YYYY-MM-DD'), ignoring DST. */
export const daysUntil = (due, today) => Math.round((Date.UTC(...ymd(due)) - Date.UTC(...ymd(today))) / 864e5);
const ymd = k => { const [y, m, d] = k.split('-').map(Number); return [y, m - 1, d]; };

/** Short Indonesian deadline text and whether it is late. */
export function dueText(due, today, short) {
  const n = daysUntil(due, today);
  return { text: n < 0 ? `telat ${-n} hari` : n === 0 ? 'hari ini' : n === 1 ? 'besok' : n < 7 ? `${n} hari lagi` : short, late: n < 0, soon: n >= 0 && n <= 1 };
}
