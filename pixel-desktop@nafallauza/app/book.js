// Journal cover as pixel art: 44x60 grid, drawn once and scaled up x4 with nearest-neighbour.
import { Canvas } from './canvas.js';
import { C, POSES } from './scene.js';

export const BOOK_W = 44, BOOK_H = 60, BOOK_SCALE = 4;
// Where the name plate sits (grid units); ui.js puts the title text there.
export const PLATE = { x: 12, y: 29, w: 21, h: 12 };

export function drawBook() {
  const cv = new Canvas(BOOK_W, BOOK_H);
  const r = (x, y, w, h, c) => { cv.fillStyle = c; cv.fillRect(x, y, w, h); };
  const OUT = '#2a1c16', LEATHER = '#7a4a2e', HI = '#8a5838', LO = '#5e3820', STITCH = '#d9a86c', GOLD = '#e2b04a', GOLD_HI = '#f2d28a';

  // pages showing at the right and bottom edge
  r(4, 3, 39, 55, OUT); r(5, 4, 37, 53, '#efe3cf');
  for (let y = 6; y < 56; y += 2) r(40, y, 2, 1, '#cdb48f');
  for (let x = 8; x < 40; x += 3) r(x, 55, 2, 1, '#cdb48f');

  // leather cover with a little grain
  r(0, 0, 40, 56, OUT); r(1, 1, 38, 54, LEATHER);
  for (let i = 0; i < 40; i++) r(9 + ((i * 17) % 28), 2 + ((i * 29) % 51), 1, 1, i % 3 ? HI : LO);

  // spine with gold rings
  r(1, 1, 6, 54, LO); r(7, 1, 1, 54, OUT);
  for (let y = 5; y < 52; y += 7) { r(3, y, 2, 3, GOLD); r(3, y, 2, 1, GOLD_HI); }

  // stitching
  for (let x = 10; x < 37; x += 3) { r(x, 4, 2, 1, STITCH); r(x, 51, 2, 1, STITCH); }
  for (let y = 4; y < 52; y += 3) { r(10, y, 1, 2, STITCH); r(36, y, 1, 2, STITCH); }

  // gold corner guards
  for (const y of [1, 54]) { r(35, y, 4, 1, GOLD); r(36, y === 1 ? 2 : 53, 3, 1, GOLD); r(38, y === 1 ? 3 : 52, 1, 1, GOLD); }

  // Mochi sitting on the cover
  const pose = POSES.sit, cx = 14, cy = 12;
  pose.body.forEach(([dx, dy, w, h]) => r(cx + dx - 1, cy + dy - 1, w + 2, h + 2, C.k));
  pose.body.forEach(([dx, dy, w, h, c]) => r(cx + dx, cy + dy, w, h, C[c]));
  pose.detail.forEach(([dx, dy, w, h, c]) => r(cx + dx, cy + dy, w, h, C[c]));

  // name plate
  const p = PLATE;
  r(p.x - 1, p.y - 1, p.w + 2, p.h + 2, OUT); r(p.x, p.y, p.w, p.h, '#f6ead8');
  r(p.x + 1, p.y + 1, p.w - 2, 1, '#d9c2a0'); r(p.x + 1, p.y + p.h - 2, p.w - 2, 1, '#d9c2a0');

  // strap with buckle over the right edge
  r(34, 31, 10, 8, OUT); r(35, 32, 8, 6, LO);
  r(38, 30, 5, 10, OUT); r(39, 31, 3, 8, GOLD); r(39, 31, 3, 1, GOLD_HI); r(40, 33, 1, 4, LO);

  // ribbon bookmark
  r(27, 56, 4, 4, '#c45a4a'); r(28, 59, 2, 1, '#a8483b');
  cv.clearRect(28, 59, 2, 1);
  cv.surface.flush();
  return cv.surface;
}
