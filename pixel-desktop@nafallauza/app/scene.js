// Pixel room drawn at 320x180; main.js scales it up with nearest-neighbour filtering.
import { Canvas } from './canvas.js';

export const W = 320, H = 180;

// Cat sprite (20x14 grid, facing right); also used for the journal cover.
export const C = { o: '#e8923c', d: '#b9622a', k: '#2a1c16', w: '#f6ead8', p: '#ee95a2' };
const LEGS0 = [[4, 11, 2, 3, 'o'], [7, 11, 2, 2, 'o'], [10, 11, 2, 3, 'o'], [13, 11, 2, 2, 'o']];
const LEGS1 = [[4, 11, 2, 2, 'o'], [7, 11, 2, 3, 'o'], [10, 11, 2, 2, 'o'], [13, 11, 2, 3, 'o']];
const WALK_BODY = [[1, 1, 2, 7, 'o'], [3, 6, 12, 5, 'o'], [13, 2, 7, 6, 'o'], [13, 0, 2, 2, 'o'], [18, 0, 2, 2, 'o']];
const WALK_DETAIL = [[6, 6, 1, 2, 'd'], [9, 6, 1, 2, 'd'], [12, 6, 1, 2, 'd'], [16, 2, 1, 1, 'd'], [14, 1, 1, 1, 'p'], [18, 1, 1, 1, 'p'], [17, 6, 3, 2, 'w'], [17, 4, 1, 1, 'k'], [19, 5, 1, 1, 'p'], [13, 8, 2, 2, 'w']];
export const POSES = {
  walk0: { body: [...WALK_BODY, ...LEGS0], detail: WALK_DETAIL },
  walk1: { body: [...WALK_BODY, ...LEGS1], detail: WALK_DETAIL },
  sit: {
    body: [[1, 12, 8, 2, 'o'], [1, 10, 2, 2, 'o'], [6, 5, 8, 9, 'o'], [9, 0, 7, 6, 'o'], [9, -2, 2, 2, 'o'], [14, -2, 2, 2, 'o'], [13, 9, 2, 5, 'o']],
    detail: [[10, -1, 1, 1, 'p'], [14, -1, 1, 1, 'p'], [13, 2, 1, 1, 'k'], [13, 3, 3, 2, 'w'], [15, 3, 1, 1, 'p'], [11, 6, 2, 3, 'w'], [13, 13, 2, 1, 'w'], [7, 7, 1, 2, 'd'], [7, 10, 1, 2, 'd'], [11, 0, 1, 1, 'd']],
  },
  sleep: {
    body: [[1, 11, 4, 3, 'o'], [3, 8, 13, 6, 'o'], [12, 6, 7, 6, 'o'], [12, 4, 2, 2, 'o'], [16, 4, 2, 2, 'o']],
    detail: [[14, 8, 2, 1, 'k'], [16, 9, 3, 2, 'w'], [18, 9, 1, 1, 'p'], [6, 8, 1, 2, 'd'], [9, 8, 1, 2, 'd'], [13, 5, 1, 1, 'p'], [16, 5, 1, 1, 'p'], [1, 11, 2, 1, 'd']],
  },
};

export function createScene() {
  const FLOOR = 164;
  const ctx = new Canvas(W, H), lctx = new Canvas(W, H), bg = new Canvas(W, H);
  let g = ctx; // drawing target for r(); the static room is drawn once into bg
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  let env = { phase: 'siang', weather: 'cerah' };
  let tick = 0, flash = 0, bolt = [];

  // ---------- outside the window ----------
  const G = { x: 26, y: 22, w: 82, h: 66 };
  const SKY = {
    pagi: ['#8ec1ea', '#a7cfee', '#c4def0', '#f1dcbc', '#f6c99b'],
    siang: ['#3d8de0', '#55a0e7', '#71b2ec', '#8fc3f0', '#acd4f3'],
    sore: ['#3a4688', '#77589a', '#c96c7c', '#ec9469', '#f6bf78'],
    malam: ['#0c1230', '#121a3e', '#19234c', '#212d5a', '#293768'],
  };
  const HILL = { pagi: '#7da38a', siang: '#5f9a6a', sore: '#6a5a78', malam: '#1d2a3a' };
  const TOWN = { pagi: '#8a8f9c', siang: '#7b8494', sore: '#4b3f5a', malam: '#141a28' };
  const STARS = Array.from({ length: 18 }, () => [Math.floor(rnd() * G.w), Math.floor(rnd() * 34)]);
  const CLOUDS = Array.from({ length: 6 }, () => ({ x: rnd() * G.w, y: 3 + rnd() * 26, w: 14 + Math.floor(rnd() * 12), sp: 0.05 + rnd() * 0.1 }));
  const DROPS = Array.from({ length: 60 }, () => ({ x: rnd() * (G.w + 20), y: rnd() * G.h }));
  const BUILDINGS = [[0, 9, 12], [10, 7, 18], [18, 10, 10], [29, 6, 22], [36, 11, 14], [48, 8, 9], [57, 9, 19], [67, 7, 12], [74, 9, 16]];

  function dim(c) {
    const night = env.phase === 'malam';
    const g = { berawan: [0.35, night ? '#2a2f3d' : '#a3abb4'], hujan: [0.6, night ? '#1c202b' : '#6f7884'], badai: [0.75, night ? '#14161e' : '#4a505c'] }[env.weather];
    return g ? mix(c, g[1], g[0]) : c;
  }

  function sun(x, y, c) { r(x + 2, y, 5, 9, c); r(x, y + 2, 9, 5, c); r(x + 1, y + 1, 7, 7, c); }

  function drawOutside() {
    const night = env.phase === 'malam', wet = env.weather === 'hujan' || env.weather === 'badai';
    ctx.save(); ctx.beginPath(); ctx.rect(G.x, G.y, G.w, G.h); ctx.clip();
    const bands = SKY[env.phase].map(dim), bh = Math.ceil(G.h / bands.length);
    bands.forEach((c, i) => r(G.x, G.y + i * bh, G.w, bh, c));

    if (night && !wet) STARS.forEach(([x, y], i) => { if ((tick + i * 7) % 40 > 3) r(G.x + x, G.y + y, 1, 1, '#f4f1d0'); });
    if (!wet) {
      if (night) { sun(G.x + 58, G.y + 7, '#f2edd4'); r(G.x + 61, G.y + 7, 6, 7, bands[0]); }
      else {
        const [x, y] = { pagi: [10, 30], siang: [37, 5], sore: [62, 30] }[env.phase];
        if (env.phase === 'sore') sun(G.x + x - 1, G.y + y - 1, '#f8c98a'), sun(G.x + x + 1, G.y + y + 1, '#f8c98a');
        sun(G.x + x, G.y + y, { pagi: '#ffe9a8', siang: '#fff3b0', sore: '#ffb36b' }[env.phase]);
      }
    }

    const n = { cerah: 2, berawan: 5, hujan: 6, badai: 6 }[env.weather];
    const cc = night ? { cerah: '#3a4260', berawan: '#343a52', hujan: '#262b3a', badai: '#1d2030' } : { cerah: '#f7f9fb', berawan: '#e3e7ec', hujan: '#a9b0b9', badai: '#6d737d' };
    CLOUDS.slice(0, n).forEach(c => {
      c.x += c.sp * (wet ? 2 : 1);
      if (c.x > G.w + 4) c.x = -c.w - 4;
      const x = G.x + c.x, y = G.y + c.y, col = cc[env.weather];
      r(x, y + 3, c.w, 4, col); r(x + 2, y + 1, Math.round(c.w * 0.5), 3, col); r(x + Math.round(c.w * 0.45), y, Math.round(c.w * 0.35), 4, col);
    });

    const hill = dim(HILL[env.phase]);
    for (let i = 0; i < G.w; i++) {
      const top = G.y + G.h - 14 - Math.round(5 + 4 * Math.sin(i / 11) + 2 * Math.sin(i / 5));
      r(G.x + i, top, 1, G.y + G.h - top, hill);
    }
    const town = dim(TOWN[env.phase]);
    BUILDINGS.forEach(([x, w, h], b) => {
      r(G.x + x, G.y + G.h - h, w, h, town);
      for (let wy = G.y + G.h - h + 2; wy < G.y + G.h - 2; wy += 3)
        for (let wx = G.x + x + 1; wx < G.x + x + w - 1; wx += 2)
          if ((wx * 7 + wy * 3 + b) % 5 < 2) r(wx, wy, 1, 1, night ? ((wx + wy + (tick >> 5)) % 11 ? '#ffd36b' : town) : mix(town, '#ffffff', 0.25));
    });

    if (wet) {
      const fast = env.weather === 'badai' ? 4 : 3, count = env.weather === 'badai' ? 60 : 40;
      DROPS.slice(0, count).forEach(d => {
        d.y += fast; d.x -= 1;
        if (d.y > G.h) { d.y = -3; d.x = rnd() * (G.w + 20); }
        r(G.x + d.x, G.y + d.y, 1, 3, night ? '#5f6b85' : '#c3cfdc');
      });
    }
    if (env.weather === 'badai') {
      if (!flash && rnd() < 0.015) {
        flash = 3; bolt = [];
        let x = 10 + rnd() * 60;
        for (let y = 0; y < 44; y += 4) { bolt.push([x, y]); x += (rnd() - 0.5) * 8; }
      }
      if (flash) {
        if (flash === 3) { ctx.fillStyle = 'rgba(255,255,240,.35)'; ctx.fillRect(G.x, G.y, G.w, G.h); }
        bolt.forEach(([x, y]) => r(G.x + x, G.y + y, 1, 4, '#fffbe0'));
      }
    }
    ctx.restore();
  }

  // ---------- room ----------
  function curtain(x) {
    const y = 13, w = 16, h = 92;
    r(x, y, w, h, '#c45a4a');
    for (let i = 2; i < w; i += 4) r(x + i, y, 1, h, '#a8483b');
    for (let i = 0; i < w; i += 4) r(x + i, y, 1, h, '#d6705f');
    r(x, y + 48, w, 3, '#e2b04a'); r(x, y + h - 2, w, 2, '#a8483b');
  }

  function drawWindow() {
    const F = '#6b4630', FL = '#8a5c3d';
    r(22, 18, 90, 4, F); r(22, 88, 90, 4, F); r(22, 18, 4, 74, F); r(108, 18, 4, 74, F);
    r(66, 22, 2, 66, F); r(26, 54, 82, 2, F);
    r(23, 19, 88, 1, FL); r(23, 19, 1, 72, FL);
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    for (let k = 0; k < 8; k++) ctx.fillRect(30 + k, 34 - k, 1, 3);
    r(16, 92, 102, 4, '#7d5236'); r(16, 92, 102, 1, '#9a6a48'); r(18, 96, 98, 2, '#5e3b26');
    r(92, 85, 8, 7, '#c8714a'); r(91, 84, 10, 2, '#d98a5c');
    r(93, 79, 2, 5, '#4f8a4a'); r(96, 77, 2, 7, '#5e9a52'); r(98, 80, 2, 4, '#3f7a3c');
    r(8, 11, 118, 2, '#3a2a22'); r(6, 10, 3, 4, '#3a2a22'); r(125, 10, 3, 4, '#3a2a22');
    curtain(10); curtain(108);
  }

  function drawRoom() {
    r(0, 0, W, 110, '#d8c3a1');
    for (let x = 3; x < W; x += 8) r(x, 0, 1, 108, '#cfb894');
    r(0, 108, W, 2, '#6e4630'); r(0, 110, W, 18, '#8b5d3e');
    for (let x = 6; x < W; x += 26) { r(x, 113, 20, 1, '#a2714f'); r(x, 113, 1, 12, '#a2714f'); r(x, 124, 20, 1, '#6e4630'); r(x + 19, 113, 1, 12, '#6e4630'); }
    r(0, 126, W, 3, '#5e3b26');
    r(0, 129, W, H - 129, '#a56d43');
    for (let y = 129, row = 0; y < H; y += 7, row++) {
      r(0, y, W, 1, '#8d5935');
      for (let x = (row % 2) * 18; x < W; x += 36) r(x, y, 1, 7, '#8d5935');
    }
  }

  function drawRug() {
    for (let y = 153; y <= 170; y++) {
      const t = (y - 161.5) / 9, hw = Math.round(64 * Math.sqrt(Math.max(0, 1 - t * t)));
      if (!hw) continue;
      r(104 - hw, y, hw * 2, 1, '#e2c58f');
      if (hw > 4) r(104 - hw + 3, y, hw * 2 - 6, 1, '#3f6f74');
      if (hw > 14 && Math.abs(t) < 0.6) r(104 - hw + 10, y, hw * 2 - 20, 1, (y % 3) ? '#3f6f74' : '#5b8f8f');
    }
  }

  const BOOKS = [[4, 14, '#c45a4a'], [3, 12, '#3f6f74'], [5, 15, '#e2b04a'], [3, 11, '#6d5a8c'], [4, 13, '#5e8a4f'], [6, 10, '#d98b52'], [3, 14, '#3a4a6a'], [4, 12, '#c45a4a']];
  const CODE = ['#7fd1b9', '#e2b04a', '#e88a9a', '#9fb7d9'];

  function drawDesk(lampOn) {
    // shelf
    r(140, 52, 88, 3, '#7b4a2c'); r(140, 52, 88, 1, '#955d39'); r(146, 55, 2, 4, '#5e3b26'); r(220, 55, 2, 4, '#5e3b26');
    let bx = 146;
    BOOKS.forEach(([w, h, c]) => { r(bx, 52 - h, w, h, c); r(bx, 52 - h + 2, w, 1, mix(c, '#ffffff', 0.3)); bx += w; });
    r(184, 40, 4, 12, '#a8483b');
    r(200, 46, 8, 6, '#c8714a'); r(202, 40, 1, 6, '#5e9a52'); r(204, 38, 2, 8, '#4f8a4a'); r(207, 41, 1, 5, '#5e9a52');
    r(214, 44, 10, 8, '#e9e1d3'); r(215, 45, 8, 6, '#f6ead8'); r(217, 47, 4, 1, '#c45a4a');
    // framed picture
    r(204, 60, 20, 14, '#6b4630'); r(206, 62, 16, 10, '#acd4f3'); r(206, 68, 16, 4, '#5f9a6a'); r(212, 65, 4, 3, '#f6ead8');
    // desk
    r(134, 108, 96, 4, '#955d39'); r(134, 112, 96, 2, '#6e4630');
    r(138, 114, 4, 40, '#7b4a2c'); r(222, 114, 4, 40, '#7b4a2c');
    r(194, 114, 28, 26, '#7b4a2c'); r(196, 116, 24, 10, '#8a5636'); r(196, 128, 24, 10, '#8a5636');
    r(206, 120, 4, 1, '#e2c58f'); r(206, 132, 4, 1, '#e2c58f');
    // monitor
    r(156, 74, 44, 28, '#33302f'); r(159, 77, 38, 22, '#1d3343');
    const scroll = tick >> 4;
    for (let i = 0; i < 6; i++) {
      const n = scroll + i, len = 6 + ((n * 37) % 22), ind = (n * 13) % 3 * 3;
      r(161 + ind, 79 + i * 3, len, 1, CODE[n % 4]);
      if (i === 5 && tick % 12 < 6) r(162 + ind + len, 78 + i * 3, 2, 2, '#f6ead8');
    }
    r(176, 102, 4, 4, '#33302f'); r(170, 106, 16, 2, '#33302f');
    // keyboard, mouse, mug
    r(166, 105, 24, 3, '#e9e1d3'); for (let k = 168; k < 188; k += 3) r(k, 106, 2, 1, '#b8ad9c');
    r(194, 106, 3, 2, '#e9e1d3');
    r(216, 100, 6, 8, '#f2efe8'); r(222, 102, 2, 4, '#f2efe8'); r(217, 100, 4, 1, '#5a3a26');
    for (let s = 0; s < 3; s++) { const p = (tick + s * 6) % 18; r(218 + (p >> 2) % 2, 98 - p / 2, 1, 1, 'rgba(255,255,255,.55)'); }
    // lamp
    r(140, 105, 12, 3, '#2f5d62'); r(144, 90, 2, 15, '#2f5d62'); r(144, 89, 8, 2, '#2f5d62');
    r(148, 84, 11, 6, '#3f6f74'); r(150, 90, 7, 1, lampOn ? '#ffe9a8' : '#2f5d62');
    // floor plant
    const sway = Math.round(Math.sin(tick / 18));
    [[288, 104, 8, 5, '#4f8a4a'], [298, 98, 9, 5, '#5e9a52'], [306, 108, 8, 5, '#3f7a3c'], [284, 118, 9, 5, '#5e9a52'], [302, 116, 9, 5, '#4f8a4a'], [294, 110, 7, 4, '#3f7a3c']]
      .forEach(([x, y, w, h, c]) => { r(x + sway, y, w, h, c); r(x + 2 + sway, y + h, 1, 140 - y - h, '#3f7a3c'); });
    r(290, 138, 22, 3, '#d98a5c'); r(292, 141, 18, 13, '#c8714a'); r(292, 146, 18, 1, '#a85c3a');
  }

  // ---------- person at the desk (seen from behind) + chair ----------
  const person = { pose: 'type', until: 0, onBreak: false };
  function personThink(now) {
    if (now < person.until) return;
    const p = Math.random();
    if (person.onBreak) { person.pose = p < 0.5 ? 'stretch' : 'look'; person.until = now + between(3000, 5000); }
    else if (p < 0.15) { person.pose = 'look'; person.until = now + between(1500, 3000); }
    else { person.pose = 'type'; person.until = now + between(6000, 14000); }
  }

  function drawPerson() {
    const HAIR = '#3a2a22', SKIN = '#e0a47c', TOP = '#4e6e9a', TOPD = '#3d5a82';
    const bob = person.pose === 'type' && tick % 8 < 4 ? 1 : 0;
    r(165, 110, 26, 22, TOP); r(167, 108, 22, 2, TOP);
    r(171, 106, 14, 3, TOPD); r(177, 112, 1, 18, TOPD);
    if (person.pose === 'stretch') {
      r(163, 84, 4, 26, TOP); r(189, 84, 4, 26, TOP); r(163, 81, 4, 3, SKIN); r(189, 81, 4, 3, SKIN);
    } else {
      r(162, 111, 4, 14, TOP); r(190, 111, 4, 14, TOP);
    }
    r(175, 103 + bob, 6, 3, SKIN);
    const hx = person.pose === 'look' ? 169 : 170;
    r(hx, 90 + bob, 16, 14, HAIR); r(hx + 1, 89 + bob, 14, 1, HAIR);
    r(hx + 3, 91 + bob, 5, 1, '#5a4232');
    if (person.pose === 'look') { r(hx - 1, 95 + bob, 2, 6, SKIN); r(hx + 16, 96 + bob, 1, 3, SKIN); }
    else { r(hx - 1, 96 + bob, 1, 3, SKIN); r(hx + 16, 96 + bob, 1, 3, SKIN); }
  }

  function drawChair() {
    r(167, 117, 22, 18, '#1f242b'); r(168, 118, 20, 16, '#2f3640'); r(170, 120, 16, 1, '#404855');
    r(164, 134, 28, 4, '#2f3640'); r(164, 134, 28, 1, '#404855');
    r(176, 138, 4, 10, '#1f242b'); r(168, 148, 20, 2, '#1f242b');
    r(167, 150, 3, 2, '#1f242b'); r(176, 150, 3, 2, '#1f242b'); r(186, 150, 3, 2, '#1f242b');
  }

  // ---------- string lights over the window ----------
  const BULBS = ['#ffd36b', '#ff8a6b', '#7fd1b9', '#e88a9a'];
  const bulbs = [];
  for (let x = 4, i = 0; x <= 132; x++) {
    const y = 4 + Math.round(4 * Math.abs(Math.sin(Math.PI * (x - 4) / 64)));
    if ((x - 4) % 8 === 4) bulbs.push([x, y, i++]);
  }
  function drawLights(lampOn) {
    for (let x = 4; x <= 132; x++) r(x, 4 + Math.round(4 * Math.abs(Math.sin(Math.PI * (x - 4) / 64))), 1, 1, '#3a2a22');
    bulbs.forEach(([x, y, i]) => {
      const on = lampOn ? (tick >> 3) % 4 !== i % 4 : false;
      const c = BULBS[i % 4];
      r(x - 1, y + 1, 3, 3, on ? c : mix(c, '#6b5a4a', 0.55));
      if (on) r(x, y + 2, 1, 1, '#fffbe8');
    });
  }

  function glow(x, y, rad, a) {
    const grad = lctx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(0,0,0,${a})`); grad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = grad; lctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  function darkness() {
    return { pagi: 0.05, siang: 0, sore: 0.18, malam: 0.5 }[env.phase] + ({ berawan: 0.05, hujan: 0.15, badai: 0.25 }[env.weather] || 0);
  }

  function drawLight(a, lampOn) {
    if (env.phase === 'sore') { ctx.fillStyle = 'rgba(255,130,60,.08)'; ctx.fillRect(0, 0, W, H); }
    if (a > 0) {
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, W, H);
      lctx.fillStyle = `rgba(14,16,40,${Math.min(a, 0.6)})`; lctx.fillRect(0, 0, W, H);
      lctx.globalCompositeOperation = 'destination-out';
      if (lampOn) glow(153, 100, 52, 0.95);
      glow(178, 88, 30, 0.7);
      if (env.phase !== 'malam') glow(67, 55, 56, 0.5);
      if (lampOn) bulbs.forEach(([x, y]) => glow(x, y + 2, 7, 0.6));
      ctx.drawImage(lctx, 0, 0);
    }
    if (lampOn) {
      const warm = ctx.createRadialGradient(153, 100, 0, 153, 100, 46);
      warm.addColorStop(0, "rgba(255,196,110,.22)"); warm.addColorStop(1, "rgba(255,196,110,0)");
      ctx.fillStyle = warm; ctx.fillRect(100, 50, 110, 100);
    }
    if (flash) { if (flash === 3) { ctx.fillStyle = 'rgba(255,255,240,.18)'; ctx.fillRect(0, 0, W, H); } flash--; }
  }

  // ---------- cat ----------
  const cat = { x: 70, dir: 1, state: 'sit', until: 0, frame: 0, forceSleep: false };
  const parts = [];

  function setCat(state, ms) { cat.state = state; cat.until = Date.now() + ms; }
  const between = (a, b) => a + Math.random() * (b - a);

  function catThink(now) {
    if (cat.forceSleep) { if (cat.state !== 'sleep') setCat('sleep', 1e9); }
    else if (now > cat.until) {
      const p = Math.random();
      if (p < 0.5) { setCat('walk', between(4000, 9000)); if (Math.random() < 0.5) cat.dir *= -1; }
      else if (p < 0.8) setCat('sit', between(3000, 7000));
      else setCat('sleep', between(12000, 30000));
    }
    if (cat.state === 'walk') {
      cat.x += cat.dir * 0.9;
      if (cat.x < 8 || cat.x > 266) { cat.dir *= -1; cat.x = Math.min(266, Math.max(8, cat.x)); }
      if (tick % 3 === 0) cat.frame ^= 1;
    }
    if (cat.state === 'sleep' && tick % 20 === 0) parts.push({ kind: 'z', x: cat.x + (cat.dir > 0 ? 16 : 2), y: FLOOR - 13, life: 30 });
  }

  function drawCat() {
    const { x, dir } = cat, top = FLOOR - 14;
    const pose = POSES[cat.state === 'walk' ? 'walk' + cat.frame : cat.state];
    const P = (dx, dy, w, h, c) => r(dir > 0 ? x + dx : x + 20 - dx - w, top + dy, w, h, c);
    pose.body.forEach(([dx, dy, w, h]) => P(dx - 1, dy - 1, w + 2, h + 2, C.k));
    pose.body.forEach(([dx, dy, w, h, c]) => P(dx, dy, w, h, C[c]));
    pose.detail.forEach(([dx, dy, w, h, c]) => P(dx, dy, w, h, C[c]));
  }

  const GLYPH = { heart: ['.#.#.', '#####', '.###.', '..#..'], z: ['###', '.#.', '###'] };
  function drawParts() {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.y -= p.kind === 'z' ? 0.4 : 0.7; p.x += p.kind === 'z' ? 0.25 : 0; p.life--;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const col = p.kind === 'z' ? '#3f6f74' : '#e0475b';
      GLYPH[p.kind].forEach((row, gy) => [...row].forEach((ch, gx) => { if (ch === '#') r(p.x + gx, p.y + gy, 1, 1, col); }));
    }
  }

  let bgDone = false;
  function draw() {
    const a = darkness(), lampOn = a > 0.15;
    if (!bgDone) { g = bg; drawRoom(); g = ctx; bgDone = true; }
    ctx.drawImage(bg, 0, 0); drawOutside(); drawWindow(); drawLights(lampOn); drawDesk(lampOn); drawRug(); drawPerson(); drawChair(); drawCat();
    drawLight(a, lampOn); drawParts();
  }

  return {
    surface: ctx.surface,
    frame() {
      const t = Date.now();
      tick++; catThink(t); personThink(t); draw();
      ctx.surface.flush();
    },
    setEnv(e) { env = e; },
    setCatSleep(on) {
      if (cat.forceSleep && !on) setCat('sit', 2500);
      cat.forceSleep = on;
    },
    setBreak(on) {
      if (on !== person.onBreak) person.until = 0;
      person.onBreak = on;
    },
    hitCat(x, y) {
      return x >= cat.x - 2 && x <= cat.x + 22 && y >= FLOOR - 18 && y <= FLOOR + 1;
    },
    pet() {
      parts.push({ kind: 'heart', x: cat.x + 8, y: FLOOR - 20, life: 22 });
      if (!cat.forceSleep) setCat('sit', 2500);
    },
    catPos() { return { x: cat.x + 10, y: FLOOR - 20 }; },
  };
}
