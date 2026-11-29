// GTK CSS for the board, generated in px: type scales with the screen like the web Pegboard (1rem = 16px at 1920 wide).
// Colors come from the same tokens as pegboard/style.css, mixed here because GTK CSS has no color-mix().
export const LIGHT = { board: '#c4c4c1', hole: '#b1b1ae', card: '#f3f3f1', ink: '#353533', muted: '#6f6f6b', line: '#dcdcd9', wood: '#8f8f8b', leaf: '#7c7c78', book: '#353533', bookInk: '#e9e9e6', onAccent: '#2c2c2a', error: '#c0453a', inkMix: 0.55 };
export const DARK = { board: '#202127', hole: '#2b2d34', card: '#2c2e35', ink: '#e3e3e0', muted: '#9496a0', line: '#3a3c44', wood: '#4a4c55', leaf: '#8e9099', book: '#3d3f48', bookInk: '#e3e3e0', onAccent: '#2c2c2a', error: '#f0907e', inkMix: 0.7 };

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const toHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
// p of a, the rest of b
export const mix = (a, b, p) => toHex(rgb(a).map((v, i) => v * p + rgb(b)[i] * (1 - p)));
const alpha = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;

export const remFor = (w, h) => Math.min(24, Math.max(14, Math.min(w, h * 16 / 9) / 120));

export function css(rem, t, accent) {
  const r = n => `${(n * rem).toFixed(2)}px`;
  const tint = mix(accent, t.card, 0.22), tintInk = mix(accent, t.ink, t.inkMix), hover = alpha(t.ink, 0.06);
  return `
window.pb { background: ${t.board}; color: ${t.ink}; font-family: "Adwaita Sans", sans-serif; font-size: ${r(1)}; }
.pb .muted { color: ${t.muted}; }
.pb .small { font-size: ${r(0.85)}; }
.pb .strong { font-weight: 500; }
.pb .card { background: ${t.card}; border-radius: ${r(0.6)}; padding: ${r(0.9)} ${r(1.05)}; font-size: ${r(0.9)}; }
.pb .head { margin-bottom: ${r(0.6)}; }
.pb .h2 { font-weight: 500; font-size: ${r(1)}; }

.pb button { background: none; background-image: none; border: none; box-shadow: none; outline: none; text-shadow: none; min-height: 0; min-width: 0; padding: 0; margin: 0; color: inherit; font-weight: inherit; transition: none; }
.pb button:focus-visible { outline: 2px solid ${accent}; outline-offset: 2px; }
.pb button.icon { min-width: ${r(2)}; min-height: ${r(2)}; padding: 0 ${r(0.4)}; border: 1px solid ${t.line}; border-radius: ${r(0.4)}; -gtk-icon-size: ${r(1)}; }
.pb button.icon.sm { min-width: ${r(1.6)}; min-height: ${r(1.6)}; border: none; font-size: ${r(1.1)}; }
.pb button.icon.accent { background: ${accent}; border-color: ${accent}; color: ${t.onAccent}; }
.pb button.btn { padding: ${r(0.45)} ${r(1)}; border: 1px solid ${t.line}; border-radius: ${r(0.4)}; }
.pb button.btn.primary { background: ${accent}; border-color: ${accent}; color: ${t.onAccent}; }
.pb button.icon:hover, .pb button.btn:hover, .pb .grid button:hover { background: ${hover}; }
.pb button.icon.accent:hover, .pb button.btn.primary:hover { background: ${mix(accent, t.ink, 0.9)}; }

.pb entry { background: none; border: 1px solid ${t.line}; border-radius: ${r(0.4)}; padding: 0 ${r(0.6)}; min-height: ${r(2.1)}; box-shadow: none; outline: none; color: ${t.ink}; }
.pb entry:focus-within { border-color: ${accent}; }
.pb entry > text > placeholder { color: ${t.muted}; }
.pb dropdown > button { border: 1px solid ${t.line}; border-radius: ${r(0.4)}; padding: ${r(0.45)} ${r(0.7)}; }
.pb colordialogbutton > button { border: 1px solid ${t.line}; border-radius: ${r(0.4)}; padding: ${r(0.3)}; min-width: ${r(3)}; min-height: ${r(1.6)}; }
.pb checkbutton check:checked { background: ${accent}; color: ${t.onAccent}; }

/* to-do */
.pb .todo .row { padding: ${r(0.45)} 0; border-bottom: 1px solid ${t.line}; }
.pb button.box { min-width: ${r(1)}; min-height: ${r(1)}; border: 2px solid ${t.muted}; border-radius: ${r(0.25)}; }
.pb button.box:hover { border-color: ${t.ink}; }
.pb .donewrap { border-top: 1px solid ${t.line}; padding-top: ${r(0.5)}; margin-top: ${r(0.3)}; }
.pb .donewrap .row { border: none; padding: ${r(0.25)} 0; }
.pb .donewrap button.box { background: ${t.muted}; border-color: ${t.muted}; }
.pb .donewrap .txt { color: ${t.muted}; text-decoration-line: line-through; }
.pb button.tag { border-radius: ${r(0.3)}; padding: ${r(0.05)} ${r(0.4)}; color: ${t.muted}; font-size: ${r(0.85)}; }
.pb button.tag.soon, .pb button.tag.late { background: ${tint}; color: ${tintInk}; }
.pb button.tag.late { font-weight: 500; }
.pb button.del { color: ${t.muted}; padding: 0 ${r(0.2)}; font-size: ${r(1.1)}; opacity: 0; }
.pb .row:hover button.del, .pb button.del:focus-visible { opacity: 1; }
.pb .add { margin-top: ${r(0.7)}; }
.pb .empty { padding: ${r(0.6)} 0; }

/* clock */
.pb .time { font-size: ${r(5.2)}; font-weight: 500; font-feature-settings: "tnum"; letter-spacing: -${r(0.1)}; }
.pb .today-line { margin-top: ${r(0.6)}; font-size: ${r(1)}; }

/* calendar */
.pb .grid label.dow { color: ${t.muted}; font-size: ${r(0.85)}; padding-bottom: ${r(0.2)}; }
.pb .grid button { border-radius: ${r(0.3)}; padding: ${r(0.22)} 0 0; font-size: ${r(0.85)}; }
.pb .grid button.off { color: ${t.muted}; opacity: 0.55; }
.pb .grid button.sel { box-shadow: inset 0 0 0 1px ${t.muted}; }
.pb .grid button.today { background: ${accent}; color: ${t.onAccent}; font-weight: 500; }
.pb .grid .dot { min-width: ${r(0.25)}; min-height: ${r(0.25)}; margin: ${r(0.04)} 0 ${r(0.06)}; border-radius: ${r(0.2)}; }
.pb .grid button.hol .dot { background: ${accent}; }
.pb .grid button.today.hol .dot { background: ${t.onAccent}; }
.pb .agenda { border-top: 1px solid ${t.line}; margin-top: ${r(0.5)}; padding-top: ${r(0.5)}; }
.pb .agenda .ev { padding: ${r(0.15)} ${r(0.3)}; border-radius: ${r(0.3)}; }
.pb .agenda .t { color: ${t.muted}; font-feature-settings: "tnum"; min-width: ${r(2.9)}; }
.pb .agenda .now { background: ${tint}; color: ${tintInk}; }
.pb .agenda .now .t { color: ${tintInk}; }
.pb button.link { color: ${tintInk}; }
.pb button.link label { text-decoration-line: underline; }

/* pomodoro */
.pb .timer { font-size: ${r(2)}; font-weight: 500; font-feature-settings: "tnum"; }
.pb .pomo.running .timer { color: ${tintInk}; }

/* journal book */
.pb button.book { background: ${t.book}; color: ${t.bookInk}; padding: ${r(0.6)} ${r(0.6)} ${r(0.6)} ${r(1)}; border-radius: ${r(0.25)} ${r(0.6)} ${r(0.6)} ${r(0.25)}; }
.pb .cover { border: 1px dashed ${mix(t.bookInk, t.book, 0.4)}; border-radius: ${r(0.3)}; font-size: ${r(0.85)}; }
.pb button.book:hover .cover { border-style: solid; }
.pb .cover .strong { font-size: ${r(1)}; }

.pb .bubble { padding: ${r(0.3)} ${r(0.7)}; border-radius: ${r(0.8)}; background: ${t.card}; font-size: ${r(0.85)}; }
.pb .dock { opacity: 0.6; }
.pb .dock:hover { opacity: 1; }
.pb .dock button.icon { background: ${t.card}; border-color: transparent; }

/* sheets (journal, settings) */
.pb .backdrop { background: ${alpha(mix(t.board, '#000000', 0.6), 0.75)}; }
.pb .sheet { background: ${t.card}; border-radius: ${r(0.8)}; padding: ${r(1.4)} ${r(1.6)}; }
.pb .sheet .title { font-size: ${r(1.15)}; font-weight: 500; }
.pb .question { font-size: ${r(1.15)}; margin: ${r(0.4)} 0 ${r(0.9)}; }
.pb .field { margin-bottom: ${r(0.8)}; font-size: ${r(0.9)}; }
.pb .field > label { margin-bottom: ${r(0.3)}; }
.pb .jtext { border: 1px solid ${t.line}; border-radius: ${r(0.4)}; padding: ${r(0.55)} ${r(0.7)}; }
.pb textview, .pb textview text { background: none; color: ${t.ink}; }
.pb .footer { margin-top: ${r(1)}; }
.pb .error { color: ${t.error}; }
`;
}
