// Meow and chime are synthesised once into small WAV files, then played with pw-play.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const RATE = 22050;
const dir = GLib.build_filenamev([GLib.get_user_cache_dir(), 'pixel-desktop']);
const lerp = (pts, t) => { for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [t0, a] = pts[i - 1], [t1, b] = pts[i]; return a + (b - a) * (t - t0) / (t1 - t0); } return pts[pts.length - 1][1]; };

function wav(samples) {
  const n = samples.length, buf = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o, s) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); buf.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt ');
  buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, 1, true);
  buf.setUint32(24, RATE, true); buf.setUint32(28, RATE * 2, true); buf.setUint16(32, 2, true); buf.setUint16(34, 16, true);
  str(36, 'data'); buf.setUint32(40, n * 2, true);
  samples.forEach((s, i) => buf.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Uint8Array(buf.buffer);
}

function meow() {
  const out = [], len = 0.55 * RATE;
  let phase = 0, lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / RATE, f = lerp([[0, 420], [0.12, 780], [0.45, 520], [0.55, 500]], t);
    phase = (phase + f / RATE) % 1;
    const saw = 2 * phase - 1, cut = lerp([[0, 0.25], [0.12, 0.45], [0.45, 0.2], [0.55, 0.2]], t);
    lp += cut * (saw - lp);
    out.push(lp * lerp([[0, 0], [0.04, 0.55], [0.3, 0.4], [0.5, 0], [0.55, 0]], t));
  }
  return out;
}

function chime() {
  const out = new Array(Math.round(0.9 * RATE)).fill(0);
  [660, 880, 990].forEach((hz, k) => {
    const start = Math.round(k * 0.18 * RATE);
    for (let i = 0; i < 0.5 * RATE && start + i < out.length; i++)
      out[start + i] += (Math.sin(2 * Math.PI * hz * i / RATE) > 0 ? 0.2 : -0.2) * Math.exp(-i / RATE * 9);
  });
  return out;
}

const SOUNDS = { meow, chime };
function path(name) {
  const p = GLib.build_filenamev([dir, name + '.wav']);
  if (!GLib.file_test(p, GLib.FileTest.EXISTS)) {
    GLib.mkdir_with_parents(dir, 0o700);
    GLib.file_set_contents(p, wav(SOUNDS[name]()));
  }
  return p;
}

export function play(name) {
  try { Gio.Subprocess.new(['pw-play', path(name)], Gio.SubprocessFlags.STDERR_SILENCE); }
  catch { try { Gio.Subprocess.new(['paplay', path(name)], Gio.SubprocessFlags.STDERR_SILENCE); } catch { /* no audio tool */ } }
}
