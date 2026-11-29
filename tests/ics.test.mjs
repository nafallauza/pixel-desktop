import assert from 'node:assert';
import { parseIcs } from '../pixel-desktop@nafallauza/app/ics.js';

const ics = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20260321', 'SUMMARY:Hari Idul Fitri', 'DESCRIPTION:Hari libur nasional', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20260320', 'SUMMARY:Cuti Bersama Idul Fitri', 'DESCRIPTION:Hari libur nasional\\nTanggal bersifat',
  ' tentatif', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261231', 'SUMMARY:Malam Tahun Baru', 'DESCRIPTION:Perayaan\\nUntuk menyembunyikan', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20260501', 'SUMMARY:Hari Buruh Internasional\\, Pekerja', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

assert.deepStrictEqual(parseIcs(ics), {
  '2026-03-21': ['Hari Idul Fitri'],
  '2026-03-20': ['Cuti Bersama Idul Fitri'],
  '2026-05-01': ['Hari Buruh Internasional, Pekerja'],
});
console.log('ics ok');
