// Cairo drawings for the board: the pegboard holes, the shelf with plant and cat, the cat on the journal cover.
// Shapes use the same coordinates as the SVG in pegboard/index.html (shelf viewBox 210×72, cover icon 40×22).
export const SHELF_W = 210, SHELF_H = 72;
export const CAT_BOX = [104, 17, 172, 57]; // clickable area of the cat in shelf coordinates

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const fill = (cr, color) => { cr.setSourceRGB(...hex(color)); cr.fill(); };
function roundRect(cr, x, y, w, h, r) {
  cr.newSubPath();
  cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  cr.arc(x + r, y + r, r, Math.PI, 1.5 * Math.PI);
  cr.closePath();
}
const poly = (cr, pts) => { cr.moveTo(...pts[0]); pts.slice(1).forEach(p => cr.lineTo(...p)); cr.closePath(); };
function ellipse(cr, cx, cy, rx, ry, deg) {
  cr.newSubPath();
  cr.save();
  cr.translate(cx, cy);
  cr.rotate(deg * Math.PI / 180);
  cr.scale(rx, ry);
  cr.arc(0, 0, 1, 0, 2 * Math.PI);
  cr.restore();
}

// Holes every 1.25rem, radius .13rem, like the web board's radial-gradient.
export function drawBoard(cr, w, h, rem, t) {
  cr.setSourceRGB(...hex(t.board));
  cr.paint();
  const step = 1.25 * rem, r = 0.13 * rem;
  for (let y = step / 2; y < h; y += step)
    for (let x = step / 2; x < w; x += step) { cr.newSubPath(); cr.arc(x, y, r, 0, 2 * Math.PI); }
  fill(cr, t.hole);
}

// awake: eyes open; tail: rotation in degrees around the tail's root.
export function drawShelf(cr, w, t, accent, awake, tail) {
  if (!w) return; // not laid out yet
  const s = w / SHELF_W;
  cr.scale(s, s);
  // each shape is filled on its own: overlapping shapes drawn in opposite directions would cut holes in each other
  const each = (color, ...shapes) => shapes.forEach(draw => { draw(); fill(cr, color); });
  each(t.wood, () => roundRect(cr, 26, 62, 4, 8, 1), () => roundRect(cr, 180, 62, 4, 8, 1), () => roundRect(cr, 0, 57, 210, 6, 2));
  each(t.leaf, () => ellipse(cr, 21, 33, 4.5, 10, -28), () => ellipse(cr, 35, 33, 4.5, 10, 28), () => ellipse(cr, 28, 28, 4.5, 12, 0));
  each(t.card, () => roundRect(cr, 15, 40, 26, 4, 1.5), () => poly(cr, [[17, 44], [39, 44], [36.5, 57], [19.5, 57]]));

  cr.save();
  cr.translate(136, 53); cr.rotate(tail * Math.PI / 180); cr.translate(-136, -53);
  cr.moveTo(136, 53); cr.curveTo(122, 56, 110, 56, 108, 46); cr.curveTo(107, 42, 110, 40, 112, 41);
  cr.setLineWidth(3.5); cr.setLineCap(1 /* ROUND */);
  cr.setSourceRGB(...hex(t.ink)); cr.stroke();
  cr.restore();
  each(t.ink, () => roundRect(cr, 124, 38, 40, 19, 9.5), () => poly(cr, [[150, 29], [152, 19], [159, 26]]),
    () => poly(cr, [[170, 29], [168, 19], [161, 26]]), () => { cr.newSubPath(); cr.arc(160, 34, 11, 0, 2 * Math.PI); });
  cr.setSourceRGB(...hex(accent));
  if (awake) {
    for (const x of [156, 164]) { cr.newSubPath(); cr.arc(x, 34, 1.6, 0, 2 * Math.PI); }
    cr.fill();
  } else {
    // the SVG's "q2 1.6 4 0" closed-eye curves as cubics
    for (const x of [154, 162]) { cr.moveTo(x, 35); cr.curveTo(x + 4 / 3, 36.07, x + 8 / 3, 36.07, x + 4, 35); }
    cr.setLineWidth(1.2); cr.stroke();
  }
}

export function drawCoverCat(cr, w, color) {
  if (!w) return; // not laid out yet
  const s = w / 40;
  cr.scale(s, s);
  for (const draw of [() => roundRect(cr, 6, 9, 22, 11, 5.5), () => poly(cr, [[18, 4], [19.5, 0], [23, 3.5]]),
    () => poly(cr, [[30, 4], [28.5, 0], [25, 3.5]]), () => { cr.newSubPath(); cr.arc(24, 8, 6, 0, 2 * Math.PI); }]) { draw(); fill(cr, color); }
}
