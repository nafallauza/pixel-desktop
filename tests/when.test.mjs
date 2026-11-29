import assert from 'node:assert/strict';
import { parseTime, daysUntil, dueText } from '../pixel-desktop@nafallauza/app/when.js';

assert.equal(parseTime(''), null);
assert.deepEqual(parseTime('9'), { start: [9, 0], end: null });
assert.deepEqual(parseTime('09:30'), { start: [9, 30], end: null });
assert.deepEqual(parseTime('9.30-11'), { start: [9, 30], end: [11, 0] });
assert.deepEqual(parseTime('13:00 - 14:15'), { start: [13, 0], end: [14, 15] });
for (const bad of ['25', '9:75', '11-9', 'besok', '9-9']) assert.equal(parseTime(bad), undefined, bad);

assert.equal(daysUntil('2026-12-01', '2026-11-29'), 2);
assert.equal(daysUntil('2027-01-01', '2026-12-31'), 1);
assert.equal(daysUntil('2026-11-27', '2026-11-29'), -2);
assert.deepEqual(dueText('2026-11-27', '2026-11-29', 'x'), { text: 'telat 2 hari', late: true, soon: false });
assert.equal(dueText('2026-11-29', '2026-11-29', 'x').text, 'hari ini');
assert.equal(dueText('2026-11-30', '2026-11-29', 'x').text, 'besok');
assert.equal(dueText('2026-12-20', '2026-11-29', '20 Des').text, '20 Des');
console.log('when ok');
