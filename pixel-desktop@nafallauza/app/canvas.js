// The small slice of the Canvas 2D API that scene.js uses, on top of cairo.
import cairo from 'cairo';

const colors = new Map();
function rgba(c) {
  let v = colors.get(c);
  if (v) return v;
  if (c[0] === '#') v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).concat(1);
  else { const m = c.match(/[\d.]+/g).map(Number); v = [m[0] / 255, m[1] / 255, m[2] / 255, m[3] ?? 1]; }
  colors.set(c, v);
  return v;
}

export class Canvas {
  constructor(w, h) {
    this.surface = new cairo.ImageSurface(cairo.Format.ARGB32, w, h);
    this.cr = new cairo.Context(this.surface);
    this.fillStyle = '#000000';
  }

  fillRect(x, y, w, h) {
    const s = this.fillStyle;
    if (typeof s === 'string') this.cr.setSourceRGBA(...rgba(s));
    else this.cr.setSource(s.pattern);
    this.cr.rectangle(x, y, w, h);
    this.cr.fill();
  }

  clearRect(x, y, w, h) {
    this.cr.save();
    this.cr.setOperator(cairo.Operator.CLEAR);
    this.cr.rectangle(x, y, w, h);
    this.cr.fill();
    this.cr.restore();
  }

  set globalCompositeOperation(op) { this.cr.setOperator(op === 'destination-out' ? cairo.Operator.DEST_OUT : cairo.Operator.OVER); }

  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    const pattern = new cairo.RadialGradient(x0, y0, r0, x1, y1, r1);
    return { pattern, addColorStop: (o, c) => pattern.addColorStopRGBA(o, ...rgba(c)) };
  }

  drawImage(other, x, y) {
    other.surface.flush();
    this.cr.setSourceSurface(other.surface, x, y);
    this.cr.paint();
  }

  save() { this.cr.save(); }
  restore() { this.cr.restore(); }
  beginPath() { this.cr.newPath(); }
  rect(x, y, w, h) { this.cr.rectangle(x, y, w, h); }
  clip() { this.cr.clip(); }
}
