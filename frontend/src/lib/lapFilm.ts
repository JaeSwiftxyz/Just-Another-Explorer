import { lapScenes, type Scene } from './lapScenes.ts';
import type { LapScript, Moment } from './lapScript';

/** Draws the Victory Lap and Walk of Shame films: one 1920x1080 frame for any moment, needing only a canvas and the fonts. */

/** The drop is at 20 s and a bar lasts 2.5 s. The sound files skip four bars at 27.5 s, so the beat rests from 29 to 31 s and the song fades out by itself.
    These are the times of the 35 second film. The long one plays the same bars and the same ending, in the order of SHOTS. */
const DROP = 20, BARS = [DROP, 22.5, 25], CHECK = 27.5, PRINT = 28.97, STAMP = 30.22, TEAR = 30.96, LAND = 32.52;
/** The 13 bars of the 60 second film after the drop: each moment, then its proof. The song stops dead in the tenth, which is what the hush is for. */
const SHOTS: ['main' | 'proof' | 'hush', number][] = [['main', 0], ['proof', 0], ['main', 1], ['proof', 1], ['main', 2], ['proof', 2], ['main', 3], ['proof', 3], ['main', 4], ['hush', 4], ['proof', 4], ['main', 5], ['proof', 5]];
const MORE = 25; // how much later the long film's ending starts
/** Where the beats fall inside a bar. The last two carry each bar's big line. */
const ON = [0, 0.34, 0.65, 0.96, 1.28], BIG = 1.59, SMALL = 1.9;
export type Film = (ctx: CanvasRenderingContext2D, script: LapScript, time: number, blur?: number) => void;
interface SayOptions {
  font?: string;
  ls?: number;
  align?: CanvasTextAlign;
  a?: number;
  rot?: number;
  s?: number;
  sx?: number;
  line?: number;
  from?: number;
}

/** Each film keeps its own scratch canvases, so a preview and an export can run side by side. The server makes small copies: scratch work at their size, and no emoji, because it has no font for them. */
export function createFilm(scale = 1, emojis = true): Film {
  const W = 1920, H = 1080, INK = '#08090d', TAU = Math.PI * 2;
  const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), p = (t: number, from: number, len: number) => clamp((t - from) / len), mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const out = (k: number) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k)), inn = (k: number) => k ** 3, io = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2), back = (k: number) => 1 + 3.2 * (k - 1) ** 3 + 2.2 * (k - 1) ** 2;
  const rnd = (a: number, b = 1) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const rgba = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
  const commas = (n: number) => Math.round(n).toLocaleString('en-US');
  const reelAt = (t: number) => 15 * (1 - (1 - p(t, TEAR + 0.12, 1.44)) ** 2.2); // the ticks in the sound files follow this curve

  // [time, shake px, colour split px]
  const HITS: [number, number, number][] = [];
  const BEAT: [number, number, number][] = [[0, 26, 16], [0.34, 14, 8], [0.65, 22, 13], [0.96, 11, 6], [1.28, 7, 3], [BIG, 26, 15], [SMALL, 12, 6], [2.37, 8, 4]];
  for (const s of BARS) for (const [d, a, q] of BEAT) HITS.push([s + d, a, q]);
  for (const [d, a, q] of BEAT.slice(0, 4)) HITS.push([CHECK + d, a, q]);
  HITS.push([STAMP, 10, 0], [TEAR, 40, 24], [LAND, 30, 16], [LAND + 0.63, 9, 4], [LAND + 0.94, 7, 3], [LAND + 1.57, 8, 4]);

  const CUTS = [...HITS.map(([h]) => h), PRINT, 19.62];
  let c: CanvasRenderingContext2D, now = 0; // the canvas being drawn on, and the frame's own time: rolling numbers change once a frame, never inside its blur
  const face = (size: number, font = 'Archivo Black', ls = -0.035) => { c.font = `${font === 'IBM Plex Mono' ? 500 : font === 'Plus Jakarta Sans' ? 800 : 400} ${size}px "${font}"`; c.letterSpacing = `${ls * size}px`; };
  const wide = (s: string, size = 100) => { face(size); return c.measureText(s).width + size * 0.035; };
  const fit = (s: string, w = 1760, max = 430) => Math.min(max, (w / wide(s)) * 100);
  function say(s: string, x: number, y: number, size: number, color: string, o: SayOptions = {}) { // y is the middle of the capitals
    if (!emojis) s = s.replace(' ❤️', ''); c.save(); face(size, o.font, o.ls); c.fillStyle = color; c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic'; c.globalAlpha *= o.a ?? 1; c.translate(x, y); if (o.rot) c.rotate(o.rot); if (o.sx || o.s) c.scale(o.sx ?? o.s ?? 1, o.s ?? 1);
    if (o.line) { c.strokeStyle = color; c.lineWidth = o.line; c.strokeText(s, 0, size * 0.35); } else c.fillText(s, 0, size * 0.35); c.restore();
  }
  // lands big to small on a hit
  const slam = (s: string, t: number, at: number, x: number, y: number, size: number, color: string, o: SayOptions = {}) => { if (t < at) return; const k = out(p(t, at, 0.28)); say(s, x, y, size, color, { ...o, s: mix(o.from ?? 1.7, 1, k) * (1 + 0.02 * (t - at)), a: clamp((t - at) * 30 + 0.3) * (o.a ?? 1) }); };
  const box = (x: number, y: number, w: number, h: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const raised = (x: number, y: number, w: number, h: number, r: number, color = '#15181f', d = 7) => { box(x + d, y + d, w, h, r, 'rgba(0,0,0,.55)'); box(x - d * 0.6, y - d * 0.6, w, h, r, 'rgba(255,255,255,.05)'); box(x, y, w, h, r, color); };
  const energy = (t: number) => HITS.reduce((m, [h, a]) => (t >= h && t < h + 0.7 ? Math.max(m, (a / 26) * Math.exp((h - t) * 7)) : m), 0);

  function beams(t: number, col: string, full = false) { // Linear Beam: light shafts that flare on the hits
    c.fillStyle = full ? col : INK; c.fillRect(0, 0, W, H); const e = energy(t);
    const g = c.createRadialGradient(880, 620, 0, 880, 620, 1300); g.addColorStop(0, full ? 'rgba(255,255,255,.22)' : rgba(col, 0.2 + e * 0.14)); g.addColorStop(1, full ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.transform(1, 0, -0.42, 1, 230, 0);
    for (let i = 0; i < 11; i++) { const w = 26 + rnd(i) * 150, x = ((rnd(i, 4) * 2700 + t * (60 + rnd(i, 9) * 260)) % 2700) - 260, b = c.createLinearGradient(x, 0, x + w, 0), a = (0.035 + 0.05 * rnd(i, 2)) * (1 + e * 1.8); b.addColorStop(0, 'rgba(255,255,255,0)'); b.addColorStop(0.5, full ? `rgba(255,255,255,${a * 1.2})` : rgba(i % 3 ? col : '#ffffff', a)); b.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = b; c.fillRect(x, 0, w, H); }
    c.restore();
  }

  /* ── every day of the wallet, one square each ── */
  const COLS = 28, PITCH = 68, CELLS = 448, cell = (i: number) => [10 + (i % COLS) * PITCH, -4 + Math.floor(i / COLS) * PITCH];
  function days(t: number, D: LapScript, lit: (i: number) => number, dim: number, hot = -1) {
    const max = Math.sqrt(Math.max(...D.days));
    Array.from({ length: CELLS }, (_, i) => D.days[i] ?? 0).forEach((n, i) => { const [x, y] = cell(i), k = back(p(t, lit(i), 0.22)); if (t < lit(i)) { box(x, y, 58, 58, 13, `rgba(255,255,255,${0.03 * dim})`); return; } const s = 58 * clamp(k, 0, 1.2), v = n ? 0.2 + 0.8 * Math.min(1, (Math.sqrt(n) / max) * 1.8) : 0, q = x + 29 - s / 2, r = y + 29 - s / 2; box(q + 3, r + 4, s, s, 13, `rgba(0,0,0,${0.4 * dim})`); box(q, r, s, s, 13, n || i === hot ? rgba(D.accent, (i === hot ? 1 : v) * dim) : `rgba(255,255,255,${0.05 * dim})`); });
  }

  function history(k: number, D: LapScript) { // the days filling in; a young wallet's few days are drawn big enough to see
    if (D.days.length >= 200) days(k, D, (i) => (i / CELLS) * 0.9, 0.9); else squares(k, D);
  }
  function squares(k: number, D: LapScript, mark?: [number, number]) { // a marked stretch stands out from the rest
    const n = D.days.length, cols = Math.ceil(Math.sqrt(n * 2)), rows = Math.ceil(n / cols), z = Math.min(1760 / cols, 800 / rows, 300), max = Math.sqrt(Math.max(...D.days));
    D.days.forEach((v, i) => { const s = z * 0.86 * back(clamp((k - (i / n) * 0.75) * 6)); if (s > 0) box(960 + ((i % cols) - (cols - 1) / 2) * z - s / 2, 500 + (Math.floor(i / cols) - (rows - 1) / 2) * z - s / 2, s, s, s * 0.2, mark && i >= mark[0] && i < mark[0] + mark[1] ? (v ? D.accent : 'rgba(255,255,255,.6)') : v ? rgba(D.accent, mark ? 0.2 : 0.3 + 0.65 * (Math.sqrt(v) / max)) : 'rgba(255,255,255,.07)'); });
  }

  /* ── before the drop ── */
  const MONO = { font: 'IBM Plex Mono', ls: -0.02 };
  // comes up out of the dark and leaves the same way
  const rise = (s: string, t: number, at: number, to: number, x: number, y: number, size: number, color: string, o: SayOptions = {}) => { if (t < at || t >= to) return; const k = out(p(t, at, 0.8)); say(s, x, y + (1 - k) * 36, size, color, { align: 'center', ...o, s: 1 + 0.012 * (t - at), a: k * (1 - p(t, to - 0.22, 0.22)) * (o.a ?? 1) }); };

  /* ── the openings: 20 seconds each, up to the drop ── */
  const CARDS = [3.15, 6.92, 8.81, 11.88, 13.56, 15.46, 16.23, 17.27, 18.77, 19.4];
  const bars = () => { c.fillStyle = '#000'; c.fillRect(-60, -60, W + 120, 178); c.fillRect(-60, 962, W + 120, 178); };
  function trailerOpening(t: number, D: LapScript) {
    const hype = D.mode === 'hype', AT = CARDS; c.fillStyle = '#040506'; c.fillRect(0, 0, W, H); if (t >= 19.4) return;
    if (t < 2.75) { c.save(); c.globalAlpha = 1 - p(t, 2.5, 0.25); c.fillStyle = hype ? '#0c5a3c' : '#7d1024'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 4; c.strokeRect(330, 200, 1260, 680); say('THE FOLLOWING WALLET HAS BEEN', 960, 330, 50, '#fff', { ...MONO, align: 'center' }); say(hype ? 'APPROVED' : 'RESTRICTED', 960, 500, 160, '#fff', { align: 'center' }); say(hype ? 'FOR ALL AUDIENCES' : 'FOR ITS OWN GOOD', 960, 660, 72, '#fff', { align: 'center' }); say('JUST ANOTHER EXPLORER', 960, 800, 38, '#fff', { ...MONO, align: 'center' }); c.restore(); return; }
    let i = AT.length - 1; while (i >= 0 && t < AT[i]) i--; if (i < 0) return; const s = AT[i], end = AT[i + 1], len = Math.min(end - s, 3.3), k = t - s, short = len < 1.3, a = clamp(k / (short ? 0.12 : 0.5)) * (1 - p(t, s + len - (short ? 0.1 : 0.4), short ? 0.1 : 0.4)); if (a <= 0) return;
    c.save(); c.globalAlpha = a; const g = c.createRadialGradient(960 + k * 40, 620, 0, 960 + k * 40, 620, 1100); g.addColorStop(0, rgba(D.accent, 0.26)); g.addColorStop(1, 'rgba(4,5,6,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.translate(960, 540); c.scale(1.1 + k * 0.025, 1.1 + k * 0.025); c.translate(-960, -540); const f = D.moments.find((m) => m.kind === 'flip' && m.as.startsWith('BOUGHT')), st = D.moments.find((m) => m.kind === 'stack'), run = D.moments.find((m) => m.kind === 'streak');
    if (i === 1) days(t, D, () => 0, 0.5); if (i === 2 && f?.kind === 'flip' && f.line) graph(f.line, p(t, s, 2.6), D, { wide: 1 }); if (i === 4) days(t, D, (q) => s + (q / CELLS) * 1.3, 0.8);
    const proof = st ?? run; if (i === 3) { if (proof) picture(proof, p(t, s, 1.4), D); else days(t, D, (q) => s + (q / CELLS) * 1.2, 0.8); }
    c.restore(); veil(i > 0 && i < 5 ? 0.66 : 0); const word = i === 8 ? 'BASED ON A TRUE STORY.' : D.cards[i], ws = word.split(' '), half = word.length > 17 ? Math.ceil(ws.length / 2) : ws.length, L = [ws.slice(0, half).join(' '), ws.slice(half).join(' ')].filter(Boolean), z = Math.min(...L.map((l) => fit(l, 1500, 250))), sc = 1 + k * 0.022;
    c.translate(960, 540); c.scale(sc, sc); L.forEach((l, q) => say(l, 0, (q - (L.length - 1) / 2) * z * 1.05, z, q === L.length - 1 && i > 1 && i !== 3 ? D.accent : '#fff', { align: 'center' })); c.restore(); bars();
  }
  const PINGS = [2.26, 4.51, 6.92, 8.81, 11.06, 12.73, 14.03, 15.06, 16.04, 16.53, 16.84, 17.27, 17.6, 17.95, 18.24];
  const jak = { font: 'Plus Jakarta Sans', ls: -0.02 };
  function phoneOpening(t: number, D: LapScript) {
    const hype = D.mode === 'hype', ready = t >= 18.77; c.fillStyle = '#050608'; c.fillRect(0, 0, W, H); if (t >= 19.62) return;
    let buzz = 0; PINGS.forEach((at) => { if (t >= at && t < at + 0.35) buzz = Math.sin((t - at) * 170) * 7 * (1 - (t - at) / 0.35); }); if (ready && t < 19.1) buzz = Math.sin(t * 170) * 9;
    const wake = 0.35 + 0.65 * p(t, 1.75, 0.5), z = mix(1.14, 1.32, io(p(t, 1.75, 16))) + (ready ? inn(p(t, 19.15, 0.47)) * 3 : 0), g = c.createRadialGradient(960, 560, 100, 960, 560, 1150); g.addColorStop(0, rgba(D.accent, 0.24 * wake)); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const fy = ready ? mix(40, 545, inn(p(t, 19.15, 0.47))) : 40; c.save(); c.translate(960, fy); c.scale(z, z); c.rotate(-0.02 + buzz * 0.0007); c.translate(-960 + buzz, -fy);
    box(436, 26, 1048, 1500, 112, '#2a2e37'); box(448, 38, 1024, 1500, 102, '#000'); c.save(); c.beginPath(); c.roundRect(464, 54, 992, 1500, 88); c.clip(); const w = c.createLinearGradient(464, 54, 1456, 1100); w.addColorStop(0, '#10131a'); w.addColorStop(0.6, hype ? '#0f3d2e' : '#47121f'); w.addColorStop(1, '#0a0c11'); c.globalAlpha = wake; c.fillStyle = w; c.fillRect(464, 54, 992, 1100);
    box(850, 78, 220, 50, 25, '#000'); const mins = 7 + Math.floor(p(t, 2, 16.5) * 104), clock = `0${3 + Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`; say(clock, 960, 236, 190, '#fff', { ...jak, align: 'center' });
    const note = (from: string, body: string, y: number, k: number) => { c.save(); c.translate(960, y + 65); c.scale(mix(0.8, 1, k), mix(0.8, 1, k)); c.translate(-960, -y - 65); c.globalAlpha *= clamp(k * 1.5); box(500, y, 920, 134, 36, 'rgba(38,42,52,.96)'); const mine = from === 'Wallet' || from === 'Just Another Explorer'; box(524, y + 25, 84, 84, 24, mine ? D.accent : from === 'Mama ❤️' ? '#ff8fab' : '#6f7c95'); say(from[0], 566, y + 69, 50, INK, { ...jak, align: 'center' }); say(from, 634, y + 42, 32, '#aeb5c2', jak); say(body, 634, y + 90, Math.min(42, 1500 / body.length + 8), '#fff', jak); c.restore(); };
    if (ready) note('Just Another Explorer', hype ? 'Your victory lap is ready.' : 'Your walk of shame is ready.', 480, out(p(t, 18.77, 0.25)));
    else D.notes.forEach(([from, body], i) => { if (t < PINGS[i]) return; const down = PINGS.slice(i + 1).reduce((n, at) => n + out(p(t, at, 0.3)), 0); if (down < 5) note(from, body, 372 + down * 150, out(p(t, PINGS[i], 0.3))); });
    c.restore(); c.restore(); if (ready) { const f = p(t, 19.5, 0.12); c.fillStyle = `rgba(5,6,8,${f})`; c.fillRect(0, 0, W, H); }
  }
  function daysOpening(t: number, D: LapScript) {
    const hype = D.mode === 'hype', n = Math.min(D.days.length, CELLS), at = (i: number) => (i === 0 ? 1.75 : 6.92 + 10.6 * (i / n) ** 0.5), [x0, y0] = cell(0), pull = io(p(t, 6.4, 9)), z = Math.exp(mix(Math.log(9), 0, pull)), hot = D.days.indexOf(Math.max(...D.days)), [hx, hy] = cell(hot), dive = p(t, 19.05, 0.93) ** 2.6, zz = z * Math.exp(Math.log(46) * dive), fx = mix(mix(x0 + 29, 960, pull), hx + 29, Math.min(1, dive * 6)), fy = mix(mix(y0 + 29, 540, pull), hy + 29, Math.min(1, dive * 6));
    c.fillStyle = '#050608'; c.fillRect(0, 0, W, H); c.save(); c.translate(960, mix(400, 540, pull)); c.scale(zz, zz); c.translate(-fx, -fy); days(t, D, at, 1, dive > 0 ? hot : -1); c.restore(); if (t > 19.05) return;
    const g = c.createLinearGradient(0, 560, 0, 1080); g.addColorStop(0, 'rgba(5,6,8,0)'); g.addColorStop(0.55, 'rgba(5,6,8,.93)'); c.fillStyle = g; c.fillRect(0, 560, W, 520);
    let seen = 0, total = D.before; while (seen < n && t >= at(seen)) total += D.days[seen++]; if (t >= 1.75) { const day = new Date((D.from + Math.max(0, seen - 1)) * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase(); say(day, 100, 985, 74, D.accent); say(`${commas(total)}${D.more} TRANSACTION${total === 1 ? '' : 'S'}`, 1820, 985, 74, '#fff', { align: 'right' }); }
    const lines: [string, number, number][] = hype ? [['EVERYONE STARTS SOMEWHERE.', 3.15, 6.7], ['MOST PEOPLE STOP.', 8.81, 11.6], ['THIS ONE DIDN’T.', 11.88, 15.2], ['NOT EVEN CLOSE.', 16.23, 18.9]] : [['IT STARTED SMALL.', 3.15, 6.7], ['JUST ONE MORE.', 8.81, 11.6], ['OK, ONE MORE.', 11.88, 15.2], ['SOMEBODY STOP IT.', 16.23, 18.9]];
    if (!D.first) lines[0][0] = 'JUST ANOTHER DAY.'; for (const [l, a, b] of lines) rise(l, t, a, b, 960, 830, fit(l, 1500, 130), '#fff');
  }

  /* ── a line that draws itself, with the camera on its head ── */
  function graph(pts: [number, number][], k: number, D: LapScript, o: { lo?: number; zoom?: number; wide?: number } = {}) {
    const hi = Math.max(...pts.map((q) => q[1])), lo = o.lo ?? 0, X = (q: number[]) => 60 + q[0] * 1800, Y = (q: number[]) => 1000 - ((q[1] - lo) / (hi - lo)) * 860; let i = 0; while (i < pts.length - 1 && pts[i + 1][0] <= k) i++;
    const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)], m = b[0] > a[0] ? (k - a[0]) / (b[0] - a[0]) : 0, head = [k, mix(a[1], b[1], clamp(m))], hx = X(head), hy = Y(head), z = mix(o.zoom ?? 1.7, 1, o.wide ?? 0);
    c.save(); c.translate(mix(1150, 960, o.wide ?? 0), 540); c.scale(z, z); c.translate(-mix(hx, 960, o.wide ?? 0), -mix(hy, 540, o.wide ?? 0));
    c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 2; for (let g = -6; g < 40; g++) { c.beginPath(); c.moveTo(-1200 + g * 120, -900); c.lineTo(-1200 + g * 120, 2000); c.moveTo(-1200, -900 + g * 120); c.lineTo(3400, -900 + g * 120); c.stroke(); }
    c.beginPath(); c.moveTo(X(pts[0]), Y(pts[0])); for (let j = 1; j <= i; j++) c.lineTo(X(pts[j]), Y(pts[j])); c.lineTo(hx, hy); c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = rgba(D.accent, 0.22); c.lineWidth = 34; c.stroke(); c.strokeStyle = D.accent; c.lineWidth = 11; c.stroke();
    c.lineTo(hx, 1010); c.lineTo(X(pts[0]), 1010); c.closePath(); const g = c.createLinearGradient(0, 140, 0, 1010); g.addColorStop(0, rgba(D.accent, 0.42)); g.addColorStop(1, rgba(D.accent, 0)); c.fillStyle = g; c.fill();
    c.beginPath(); c.arc(X(pts[0]), Y(pts[0]), 15, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(hx, hy, 40, 0, TAU); c.fillStyle = rgba(D.accent, 0.35); c.fill(); c.beginPath(); c.arc(hx, hy, 19, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.restore();
  }
  const veil = (a: number) => { c.fillStyle = `rgba(8,9,13,${a})`; c.fillRect(0, 0, W, H); };
  // a number on its way up, keeping its signs, commas and decimals; a year is not a count
  const roll = (s: string, k: number) => { const q = /^\d{4}$/.test(s) ? null : s.match(/^(\D*)([\d,]+)(\.\d+)?(\D*)$/); if (!q || k >= 1) return s; const n = k * +(q[2].replace(/,/g, '') + (q[3] ?? '')); return q[1] + (q[3] ? n.toFixed(q[3].length - 1) : commas(n)) + q[4]; };
  function steps(vals: number[], part: number, col: string, a: number) { // each trade adds to the last
    let sum = 0; const all = [0, ...vals.map((v) => (sum += v))], lo = Math.min(...all), hi = Math.max(...all), w = W / vals.length, k = part * vals.length, Y = (q: number) => 980 - ((q - lo) / (hi - lo || 1)) * 880;
    vals.forEach((v, j) => { if (j > k) return; const y = Y(all[j]), z = Y(mix(all[j], all[j + 1], out(clamp(k - j)))), pad = Math.min(5, w * 0.1); box(j * w + pad, Math.min(y, z), w - pad * 2, Math.max(8, Math.abs(y - z)), Math.min(10, w / 3), rgba(col === INK || v > 0 ? col : '#ffffff', a)); });
  }
  /* ── the proof behind each story: a price line, a card for every time, a pillar for every win ── */
  function picture(M: Moment, k: number, D: LapScript) { // k runs from 0 to 1
    if (M.kind === 'flip' && M.line) graph(M.line, k, D, { zoom: 1.35, wide: io(p(k, 0.45, 0.5)) });
    else if (M.kind === 'flip') { const v = mix(M.cost, M.got, k), s = `$${v < 20 ? v.toFixed(2) : commas(v)}`; say(s, 960, 560, fit(M.a.length > M.b.length ? M.a : M.b, 1500, 560), D.accent, { align: 'center' }); }
    else if (M.kind === 'stack') { const n = M.items.length; M.items.forEach(([coin, side, usd], i) => { const q = out(clamp((k - 0.9 * (i / n) ** 0.7) * 7)); if (q <= 0) return; c.save(); c.translate(208 + (i % 5) * 376, 95 + Math.floor(i / 5) * 131 - k * 60); c.scale(mix(2.2, 1, q), mix(2.2, 1, q)); c.rotate((rnd(i) - 0.5) * 0.05 + (1 - q) * 0.3); raised(-180, -57, 360, 114, 20, q < 0.6 ? D.accent : '#1a1d25', 5); say(`${coin} ${side}`, -154, -24, 28, '#8a8f98', { ls: 0 }); say(usd, -154, 22, 48, D.accent); c.restore(); }); }
    else if (M.kind === 'streak') { const n = M.vals.length, w = 1800 / n, max = Math.sqrt(Math.max(...M.vals, 0.01)); M.vals.forEach((v, i) => { const q = back(clamp((k * 1.15 - i / n) * 6)), h = (240 + 560 * (Math.sqrt(v) / max)) * q; if (q <= 0) return; raised(60 + i * w, 1080 - h, w * 0.87, h + 80, 16, D.accent, 6); say(M.letter, 60 + i * w + w * 0.435, 1140 - h, Math.min(62, w * 0.57), INK, { align: 'center' }); }); }
    else if (M.steps) steps(M.steps, k, D.accent, 0.6);
    else history(k, D);
  }
  /* ── the long film: a closer look at what each story was made from ── */
  function evidence(M: Moment, k: number, D: LapScript) {
    if (M.kind === 'stack') c.translate(0, 45 * k); // the whole wall of cards fits here
    if (M.kind !== 'tally' || M.steps) return picture(M, k, D);
    if (M.week) { const max = Math.max(...M.week, 1); M.week.forEach((v, i) => { const h = 760 * (v / max) * back(clamp(k * 2.4 - i * 0.16)), x = 110 + i * 246; box(x, 900 - h, 214, h, 18, v === max ? D.accent : rgba(D.accent, 0.35)); say('SMTWTFS'[i], x + 107, 985, 92, '#fff', { align: 'center' }); }); return; }
    if (M.share !== undefined) { const lit = clamp(Math.round(M.share * 200), M.share > 0 ? 1 : 0, M.share < 1 ? 199 : 200), rank = scatter(); for (let i = 0; i < 200; i++) { const z = 74 * back(clamp(k * 5 - (i / 200) * 3)); if (z > 0) box(98 + (i % 20) * 91 - z / 2, 130 + Math.floor(i / 20) * 91 - z / 2, z, z, z / 2, rank[i] < lit ? D.accent : 'rgba(255,255,255,.13)'); } return; }
    if (M.mark) squares(k, D, M.mark); else history(k, D);
  }
  let ranks: number[] | null = null;
  const scatter = () => (ranks ??= Array.from({ length: 200 }, (_, i) => i).sort((x, y) => rnd(x, 41) - rnd(y, 41)).reduce((r: number[], cell, place) => ((r[cell] = place), r), []));
  function proof(t: number, n: number, M: Moment, D: LapScript) {
    const S = extra(D), q = t - DROP, k = out(p(q, 0, 0.35)), z = mix(1.12, 0.88, k) * (1 + q * 0.014), [a, b] = M.proof;
    if (S) S.back(t, D); else if (D.look === 'days') city(t, D, 3); else beams(t, D.accent); veil(0.5);
    c.save(); c.translate(960, 458); c.rotate((n % 2 ? 1 : -1) * 0.014 * (3 - 2 * k)); c.scale(z, z); raised(-632, -361, 1264, 722, 34, rgba(D.accent, 0.9)); c.beginPath(); c.roundRect(-620, -349, 1240, 698, 24); c.clip(); c.translate(-620, -349); c.scale(1240 / W, 1240 / W); c.fillStyle = '#0b0d14'; c.fillRect(0, 0, W, H); evidence(M, p(q, 0.12, 1.4), D); c.restore();
    if (S?.caption) S.caption(t, DROP + ON[2], a, b, D); else { slam(a, t, DROP + ON[2], 960, 850, fit(a, 1500, 92), '#fff', { align: 'center', from: 1.3 }); if (q >= BIG) say(b, 960, 928, fit(b, 1400, 54), D.accent, { align: 'center' }); }
    if (D.look === 'phone') bezel(); if (D.look === 'trailer') bars(); S?.over?.(t, D);
  }
  function hush(t: number, D: LapScript) { // three words, then the music stops and so does the film
    const q = t - CHECK; if (q < 1.25) return shout(t, ['OK.', 'PROVE', 'IT.'], D);
    c.fillStyle = '#040506'; c.fillRect(0, 0, W, H); if (q > 1.6) say(D.mode === 'hype' ? 'fine.' : 'you asked.', 960, 540, 64, 'rgba(255,255,255,.75)', { ...MONO, align: 'center' });
  }
  // how a story opens, on the first two beats, and the line it ends on
  const setup = (M: Moment): [string, string][] => M.kind === 'flip' ? [[M.a, M.as], [M.b, M.bs]] : M.kind === 'streak' ? [[M.letter === 'W' ? 'WIN.' : 'LOSS.', ''], ['AGAIN.', '']] : M.kind === 'stack' ? [[`${M.word}.`, ''], [M.count > 1 ? 'AGAIN.' : 'ONCE.', '']] : [[M.word, ''], [M.small, '']];
  const claim = (M: Moment): [string, string] => M.kind === 'flip' ? [M.big, M.small] : M.kind === 'streak' ? [`${M.count} ${M.word}`, M.big] : M.kind === 'stack' ? [M.word, M.big] : [M.n, `${M.word}.`];
  const beat = (q: number) => { let i = ON.length - 1; while (i > 0 && q < ON[i]) i--; return i; };
  // things thrown out from the middle on a hit
  function burst(t: number, at: number, n: number, draw: (i: number) => void) { const q = t - at; if (q < 0 || q > 1.6) return; for (let i = 0; i < n; i++) { const a = rnd(i, 11) * TAU, v = (380 + rnd(i, 12) * 1500) * (1 - Math.exp(-q * 3)); c.save(); c.translate(960 + Math.cos(a) * v, 540 + Math.sin(a) * v * 0.7 + q * q * 260); c.rotate((rnd(i, 13) - 0.5) * (1 + q * 5)); c.globalAlpha *= clamp((1.6 - q) * 1.6); draw(i); c.restore(); } }
  const sparks = (t: number, at: number, col: string, n = 60) => burst(t, at, n, (i) => { c.fillStyle = i % 4 ? col : '#fff'; const z = 8 + rnd(i, 14) * 26; c.fillRect(-z / 2, -z / 2, z, z); });
  // the big line and the smaller one under it, thrown at the screen
  function punchline(t: number, s: number, [a, b]: [string, string], one: string, two: string) {
    const z = fit(a, 1640, 600), e = Math.exp(-(t - s - BIG) * 7); if (t < s + BIG) return; for (let n = 5; n > 0; n--) if (e > 0.02) say(a, 960 + n * 110 * e, 430 - n * 40 * e, z, one, { align: 'center', a: 0.16 }); slam(a, t, s + BIG, 960, 430, z, one, { align: 'center', from: 2.1 }); slam(b, t, s + SMALL, 960, 850, fit(b, 1500, 190), two, { align: 'center', from: 1.4 });
  }

  /* ── the phone: everything happens on its screen ── */
  const jakFit = (s: string, w: number, max: number) => { face(100, jak.font, jak.ls); return Math.min(max, (w / c.measureText(s).width) * 100); };
  const cheer = (D: LapScript) => D.mode === 'hype' ? ['🔥', '❤️', '💰', '🚀', '👑'] : ['💀', '😭', '🤡', '📉', '🫠'];
  const stamps = new Map<string, HTMLCanvasElement>();
  function emoji(s: string) { // drawn once and reused: emoji are slow to draw as text
    let e = stamps.get(s); if (e) return e; e = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }); const g = e.getContext('2d')!; g.font = '200px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(s, 128, 138); stamps.set(s, e); return e;
  }
  const reactions = (t: number, at: number, D: LapScript) => emojis && burst(t, at, 34, (i) => { const z = (90 + rnd(i, 14) * 130) * 1.28; c.drawImage(emoji(cheer(D)[i % 5]), -z / 2, -z / 2, z, z); });
  function bezel() { c.strokeStyle = '#2a2e37'; c.lineWidth = 70; c.beginPath(); c.roundRect(-12, -12, W + 24, H + 24, 130); c.stroke(); c.strokeStyle = '#000'; c.lineWidth = 26; c.beginPath(); c.roundRect(24, 24, W - 48, H - 48, 100); c.stroke(); box(54, 430, 46, 220, 23, '#000'); }
  function bigNote(from: string, body: string, t: number, at: number, y: number, tilt: number, D: LapScript) {
    if (t < at) return; const k = out(p(t, at, 0.26)); c.save(); c.translate(960, y); c.rotate(tilt * (3 - 2 * k)); c.scale(mix(1.9, 1, k), mix(1.9, 1, k)); box(-808, -188, 1640, 400, 96, 'rgba(0,0,0,.45)'); box(-820, -200, 1640, 400, 96, '#232833'); box(-760, -125, 250, 250, 68, D.accent); say('W', -635, 4, 160, INK, { ...jak, align: 'center' }); say(from, -460, -92, jakFit(from, 1200, 72), '#aeb5c2', jak); say(body, -460, 52, fit(body, 1200, 210), '#fff'); c.restore();
  }
  function bubble(s: string, mine: boolean, y: number, t: number, at: number, D: LapScript) {
    if (t < at) return; const z = 128, w = (face(z, jak.font, jak.ls), c.measureText(s).width) + 120, k = back(p(t, at, 0.24)), x = mine ? 1770 : 150; c.save(); c.translate(x, y + 100); c.scale(k, k); box(mine ? -w : 0, -210, w, 210, 84, mine ? D.accent : '#2b303b'); box(mine ? -56 : 0, -70, 56, 70, 14, mine ? D.accent : '#2b303b'); say(s, mine ? 60 - w : 60, -104, z, mine ? INK : '#fff', jak); c.restore();
  }
  function phoneMain(t: number, bar: number, s: number, D: LapScript) {
    const M = D.moments[bar], q = t - s, hype = D.mode === 'hype';
    if (q >= BIG) { beams(t, D.accent, bar !== 1); if (bar === 1) { picture(M, 1, D); veil(0.6); } reactions(t, s + BIG, D); punchline(t, s, claim(M), bar === 1 ? D.accent : INK, bar === 1 ? '#fff' : INK); bezel(); return; }
    if (bar === 0) { // two alerts, then the app itself
      const [one, two] = setup(M); beams(t, D.accent, q < ON[1]);
      if (q < ON[2]) { bigNote(one[1] || 'Wallet', one[0], t, s, mix(540, 300, out(p(q, ON[1], 0.2))), -0.035, D); bigNote(two[1] || 'Wallet', two[0], t, s + ON[1], 760, 0.03, D); }
      else { const z = mix(1.5, 1, out(p(q, ON[2], 0.35))); c.save(); c.translate(960, 540); c.scale(z, z); c.translate(-960, -540); picture(M, p(q, ON[2], 0.74), D); c.restore(); }
    } else if (bar === 1) { // the group chat finds out
      const lines = D.round ? (hype ? ['screenshot', 'SCREENSHOT', 'who taught you', 'WHO TAUGHT YOU', 'nobody'] : ['again?', 'AGAIN???', 'who told you to', 'WHO', 'me']) : hype ? ['wait', 'WAIT', 'how', 'HOW???', 'watch this'] : ['bro', 'BRO', 'what happened', 'WHAT HAPPENED', 'so basically']; beams(t, '#5b6b8c'); const up = ON.slice(1).reduce((n, d) => n + out(p(q, d, 0.16)), 0);
      lines.forEach((l, i) => bubble(l, i === 4, 540 + (i - up) * 245 + Math.min(up, 1.5) * 170, t, s + ON[i], D));
    } else { // Mama rings, and later the boss
      const who = D.round ? 'Boss' : 'Mama ❤️';
      const ring = q < ON[3] ? Math.sin(t * 95) * 13 * Math.exp(-(q - ON[beat(q)]) * 5) : 0, no = q >= ON[3]; c.fillStyle = no ? '#12151c' : '#3b1d2b'; c.fillRect(0, 0, W, H);
      if (!no) for (let i = 0; i < 4; i++) { const k = (q * 1.5 + i / 4) % 1; c.strokeStyle = `rgba(255,143,171,${(1 - k) * 0.5})`; c.lineWidth = 14; c.beginPath(); c.arc(960, 340, 170 + k * 900, 0, TAU); c.stroke(); }
      c.save(); c.translate(ring, 0); c.fillStyle = no ? '#5a5f6b' : '#ff8fab'; c.beginPath(); c.arc(960, 340, 178, 0, TAU); c.fill(); say(who[0], 960, 346, 210, INK, { ...jak, align: 'center' }); slam(who, t, s, 960, 640, 190, '#fff', { ...jak, align: 'center', from: 1.5 }); say(no ? 'Call declined' : 'is calling…', 960, 790, 78, no ? '#ff5b6e' : '#ffd3de', { ...jak, align: 'center' });
      if (!no) for (const [x, col] of [[560, '#ff3b4e'], [1360, '#34d058']] as const) { const press = col === '#ff3b4e' && q > ON[2] ? 1 - 0.18 * Math.sin(p(q, ON[2], 0.31) * Math.PI) : 1; c.fillStyle = col; c.beginPath(); c.arc(x, 930, 92 * press, 0, TAU); c.fill(); c.save(); c.translate(x, 930); if (x < 960) c.rotate(2.36); c.strokeStyle = '#fff'; c.lineWidth = 20; c.lineCap = 'round'; c.beginPath(); c.arc(16, -16, 52, 1.75, 2.95); c.stroke(); c.restore(); }
      else if (q >= ON[4]) slam(D.round ? (hype ? 'i work here now' : 'also not now') : hype ? 'busy winning' : 'not now mama', t, s + ON[4], 960, 935, 130, '#fff', { ...jak, align: 'center', from: 1.5 }); c.restore();
    }
    bezel();
  }

  /* ── the trailer: one cut a beat, then the critics, then the cast ── */
  function star(x: number, y: number, z: number, fill: string | null, line: string) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? z * 0.42 : z; c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } c.closePath(); c.lineJoin = 'round'; if (fill) { c.fillStyle = fill; c.fill(); } c.strokeStyle = line; c.lineWidth = 10; c.stroke(); }
  function trailerMain(t: number, bar: number, s: number, D: LapScript) {
    const M = D.moments[bar], q = t - s, i = beat(q), k = q - ON[i], hype = D.mode === 'hype';
    if (q >= BIG && bar !== 1) { beams(t, D.accent); c.save(); c.translate(960, 540); c.rotate(-0.03); c.scale(1.12, 1.12); c.translate(-960, -540); picture(M, 1, D); c.restore(); veil(0.62); sparks(t, s + BIG, D.accent, 90); punchline(t, s, claim(M), D.accent, '#fff'); bars(); return; }
    if (bar === 0) { const N = D.moments[i % 3], z = 1.25 + k * 0.5; beams(t, D.accent, i === 0); c.save(); c.translate(960, 540); c.rotate([-0.05, 0.06, -0.09, 0.04, -0.06][i]); c.scale(z, z); c.translate(-960, -540); if (i) picture(N, 0.45 + k * 1.6, D); c.restore(); if (i) veil(0.4); const [n, l] = i ? D.hits[i] : [setup(M)[0][0], setup(M)[0][1]]; slam(n, t, s + ON[i], 960, l ? 480 : 540, fit(n, 1560, 460), i ? '#fff' : INK, { align: 'center', from: 1.45 }); if (l) say(l, 960, 800, fit(l, 1300, 110), i ? D.accent : INK, { align: 'center' }); }
    else if (bar === 1) { // five beats, five stars
      const got = hype ? 5 : 1; beams(t, D.accent); veil(0.35); for (let j = 0; j < 5; j++) { const at = s + ON[j]; if (t < at) continue; const lit = j < got, z = mix(2.4, 1, out(p(t, at, 0.25))) * (q >= BIG ? 0.62 : 1), y = mix(540, 280, out(p(q, BIG, 0.2))); star(960 + (j - 2) * (q >= BIG ? 215 : 340), y, 145 * z, lit ? (hype ? '#ffd23f' : D.accent) : null, lit ? (hype ? '#ffd23f' : D.accent) : 'rgba(255,255,255,.35)'); }
      if (q >= BIG) { const [a, b] = claim(M), l = `“${a} ${b}”`, two = l.length > 20 ? [`“${a}`, `${b}”`] : [l], z = Math.min(...two.map((x) => fit(x, 1600, 210))); two.forEach((x, j) => slam(x, t, s + BIG, 960, (two.length > 1 ? 500 : 590) + j * z * 1.02, z, '#fff', { align: 'center', from: 1.7 })); slam(D.round ? (hype ? '— YOUR EX, SADLY' : '— YOUR BOSS') : hype ? '— THE GROUP CHAT' : '— MAMA', t, s + SMALL, 960, 870, 92, D.accent, { align: 'center', from: 1.3 }); }
    } else { // the cast
      const rows: [string, string][] = [[D.round ? 'DIRECTED BY' : 'STARRING', D.name], ['WITH', D.hits[0].join(' ')], ['ALSO', D.hits[1].join(' ')], ...(D.round ? [['CATERING', hype ? 'MAMA' : 'MAMA, WORRIED'], ['BASED ON', hype ? 'PURE INSTINCT' : 'NO PLAN AT ALL']] : [['AND', hype ? 'NO STUNT DOUBLES' : 'NO ADULT SUPERVISION'], ['INTRODUCING', hype ? 'THE GROUP CHAT' : 'CONSEQUENCES']]) as [string, string][]]; beams(t, D.accent, i % 2 === 1); const [a, b] = rows[i], ink = i % 2 ? INK : '#fff'; say(a, 960, 300, 92, i % 2 ? INK : D.accent, { align: 'center' }); slam(b, t, s + ON[i], 960, 570, fit(b, 1640, 380), ink, { align: 'center', from: 1.4 });
    }
    bars();
  }

  /* ── the days: the squares turn into the numbers ── */
  const MC = 96, MR = 54, MZ = 20, masks = new Map<string, Uint8ClampedArray>();
  function mask(s: string) { // the text at one pixel a square
    let m = masks.get(s); if (m) return m; const was = c, g = Object.assign(document.createElement('canvas'), { width: MC, height: MR }).getContext('2d', { willReadFrequently: true })!; c = g; say(s, MC / 2, MR / 2, fit(s, 84, 44), '#fff', { align: 'center', ls: 0.01 }); c = was; const d = g.getImageData(0, 0, MC, MR).data; m = new Uint8ClampedArray(MC * MR); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3]; masks.set(s, m); return m;
  }
  function mosaic(s: string, t: number, at: number, dy: number, col: string, spread = 600) { // squares fly in and lock into the word
    const m = mask(s), q = t - at; if (q < 0) return; for (let i = 0; i < m.length; i++) { if (m[i] < 60) continue; const k = out(clamp((q - rnd(i, 21) * 0.03) / 0.15)), x = (i % MC) * MZ + 10, y = Math.floor(i / MC) * MZ + 10 + dy, z = MZ * 0.88 * Math.min(1, m[i] / 200), a = rnd(i, 22) * TAU, d = (1 - k) * spread * rnd(i, 23), flash = Math.exp(-q * 9) * rnd(i, 24); c.fillStyle = flash > 0.35 ? '#fff' : col; c.globalAlpha = 0.72 + 0.28 * rnd(i, 25); c.fillRect(x + Math.cos(a) * d - z / 2, y + Math.sin(a) * d - z / 2, z, z); } c.globalAlpha = 1;
  }
  function city(t: number, D: LapScript, speed: number) { // each day is a tower, as tall as it was busy; the camera flies over them
    const max = Math.sqrt(Math.max(...D.days)), n = Math.min(CELLS, D.days.length), rows = Math.ceil(n / COLS), go = (t - DROP) * speed, e = energy(t); c.fillStyle = '#050608'; c.fillRect(0, 0, W, H); const sky = c.createLinearGradient(0, 0, 0, 300); sky.addColorStop(0, 'rgba(0,0,0,0)'); sky.addColorStop(1, rgba(D.accent, 0.3 + e * 0.3)); c.fillStyle = sky; c.fillRect(0, 0, W, 300);
    for (let r = 22; r >= 0; r--) { const z = r + 1.4 - (go % 1), row = (((Math.floor(go) + r) % rows) + rows) % rows, u = 760 / z, floor = 250 + 1250 / z, near = clamp((23 - z) / 8); for (let j = 0; j < COLS; j++) { const v = D.days[row * COLS + j] ?? 0, x = 960 + (j - COLS / 2) * u + Math.sin(t * 0.8) * u * 1.5, h = v ? (0.2 + 1.7 * (Math.sqrt(v) / max) * (1 + e * 0.35)) * u : 0.05 * u, w = u * 0.84; if (x > W || x + w < 0) continue; const back = 250 + 1250 / (z + 0.84) - (h * z) / (z + 0.84), u2 = 760 / (z + 0.84), x2 = 960 + (j - COLS / 2) * u2 + Math.sin(t * 0.8) * u2 * 1.5; c.globalAlpha = near; c.fillStyle = v ? '#0b0d12' : '#0d1016'; c.fillRect(x, floor - h, w, h); c.fillStyle = v ? rgba(D.accent, 0.28 + 0.4 * (Math.sqrt(v) / max)) : 'rgba(255,255,255,.03)'; c.fillRect(x, floor - h, w, h); c.fillStyle = v ? D.accent : 'rgba(255,255,255,.07)'; c.beginPath(); c.moveTo(x, floor - h); c.lineTo(x + w, floor - h); c.lineTo(x2 + u2 * 0.84, back); c.lineTo(x2, back); c.fill(); } } c.globalAlpha = 1;
  }
  function daysMain(t: number, bar: number, s: number, D: LapScript) {
    const M = D.moments[bar], q = t - s, i = beat(q), [a, b] = claim(M);
    if (bar === 1) { city(t, D, 7); if (q < BIG) { veil(0.45); const j = q < ON[2] ? 0 : 1, [n, l] = setup(M)[j], at = s + ON[j * 2]; slam(n, t, at, 960, 400, fit(n, 1500, 400), D.accent, { align: 'center', from: 1.5 }); slam(l, t, at, 960, 660, fit(l, 1300, 130), '#fff', { align: 'center', from: 1.2 }); } else { veil(0.55); punchline(t, s, [a, b], '#fff', D.accent); sparks(t, s + BIG, D.accent, 80); } return; }
    if (q >= BIG) { beams(t, D.accent, bar === 2); const col = bar === 2 ? INK : D.accent; mosaic(a, t, s + BIG, -100, col, 1500); slam(b, t, s + SMALL, 960, 890, fit(b, 1500, 170), bar === 2 ? INK : '#fff', { align: 'center', from: 1.4 }); return; }
    if (bar === 0 && q >= ON[2]) { beams(t, D.accent); picture(M, p(q, ON[2], 0.74), D); return; }
    const [n, l] = bar === 0 ? setup(M)[i] : D.hits[i], full = bar === 0 && i === 0; beams(t, D.accent, full); mosaic(n, t, s + ON[i], l ? -90 : 0, full ? INK : i % 2 ? '#ffffff' : D.accent); if (l) say(l, 960, 890, fit(l, 1400, 120), full ? INK : i % 2 ? D.accent : '#fff', { align: 'center' });
  }

  /* ── the receipt ── */
  let sheet: HTMLCanvasElement, sheetFor: LapScript | null = null;
  const PW = 800, PH = 1010;
  function paper(D: LapScript) {
    if (sheetFor === D) return sheet; const was = c; sheet = document.createElement('canvas'); sheet.width = PW * 2; sheet.height = PH * 2; c = sheet.getContext('2d')!; c.scale(2, 2);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(PW, 0); for (let i = 0; i <= 40; i++) c.lineTo(PW - i * 20, i % 2 ? PH - 14 : PH); c.closePath(); c.clip(); c.fillStyle = '#fbf9f2'; c.fillRect(0, 0, PW, PH);
    const mono = { font: 'IBM Plex Mono', ls: -0.02 }, ink = '#23211d', R = D.receipt, rule = (y: number) => { c.strokeStyle = '#8c8678'; c.lineWidth = 3; c.setLineDash([10, 9]); c.beginPath(); c.moveTo(50, y); c.lineTo(PW - 50, y); c.stroke(); c.setLineDash([]); };
    say('JUST ANOTHER EXPLORER', PW / 2, 66, 34, ink, { ...mono, align: 'center' }); say(R.title, PW / 2, 140, fit(R.title, 660, 84), ink, { align: 'center' }); say(`${D.name}   ${D.date}`, PW / 2, 212, Math.min(30, 1100 / `${D.name}   ${D.date}`.length), '#625d52', { ...mono, align: 'center' }); rule(256);
    R.rows.forEach(([a, b], i) => { const y = 312 + i * 66; say(a, 50, y, 36, ink, mono); say(b, PW - 50, y, 40, ink, { ...mono, align: 'right' }); }); rule(698);
    say('TOTAL', 50, 768, 52, ink); say(R.total, PW - 50, 768, 62, ink, { align: 'right' }); for (let i = 0, x = 130; x < 660; i++) { const w = 3 + Math.floor(rnd(i, 8) * 9); if (i % 2 === 0) { c.fillStyle = '#d3cdbf'; c.fillRect(x, 850, w, 74); } x += w + 2; } say('justanotherexplorer.com', PW / 2, 956, 30, ink, { ...mono, align: 'center' }); c = was; sheetFor = D; return sheet;
  }
  /** Three words, one a beat. */
  function shout(t: number, w: string[], D: LapScript) {
    const S = extra(D), i = Math.min(2, beat(t - CHECK)), at = CHECK + ON[i], ink = ['#fff', INK, D.accent][i]; if (S && i !== 1) { S.back(t, D); veil(0.6); } else beams(t, D.accent, i === 1); if (D.look === 'days') mosaic(w[i], t, at, 0, ink); else slam(w[i], t, at, 960, 540, fit(w[i], 1640, 620), ink, { align: 'center', from: 1.6 }); if (D.look === 'phone') bezel(); if (D.look === 'trailer') bars(); S?.over?.(t, D);
  }
  function receipt(t: number, D: LapScript) {
    if (t < PRINT) return shout(t, extra(D)?.check(D.mode === 'hype') ?? ['CHECK', 'THE', 'RECEIPTS.'], D);
    const torn = Math.max(0, t - TEAR), P = paper(D), LINES = 20, n = p(t, PRINT, 0.92) * LINES, line = Math.min(LINES, Math.floor(n) + out(clamp((n % 1) * 1.7))), fed = 0.1 + (0.9 * line) / LINES, z = mix(1.75, 0.95, io(p(t, PRINT + 0.28, 0.62)));
    if (!torn) { c.fillStyle = '#050607'; c.fillRect(0, 0, W, H); const g = c.createRadialGradient(960, 300, 0, 960, 300, 900); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    c.save(); c.translate(960, 80); c.scale(z, z); c.translate(-960, -80 + mix(110, 0, io(p(t, PRINT + 0.28, 0.62)))); const shiver = t < PRINT + 0.92 ? Math.sin(t * 260) * 2.2 : 0, up = inn(p(t, TEAR, 0.42)), fall = inn(p(t, TEAR, 0.3));
    c.save(); if (torn) { c.translate(960 + up * 900, 540 + up * 300); c.rotate(0.05 + up * 0.7); c.scale(1 + up * 1.6, 1 + up * 1.6); c.translate(-960, -540); } else { c.beginPath(); c.rect(0, 62, W, 3000); c.clip(); }
    c.drawImage(P, 560 + shiver, 62 - PH * (1 - fed), PW, PH);
    if (t >= STAMP) { const k = p(t, STAMP, 0.07) ** 4, col = D.mode === 'roast' ? '#c3202f' : '#15804f', w = wide(D.receipt.stamp, 96) + 70; c.save(); c.translate(960, 938); c.rotate(-0.06); c.scale(mix(3, 1, k), mix(3, 1, k)); c.globalAlpha = k < 1 ? 0.5 : 0.9; c.strokeStyle = col; c.lineWidth = 11; c.beginPath(); c.roundRect(-w / 2, -74, w, 148, 20); c.stroke(); say(D.receipt.stamp, 0, 0, 96, col, { align: 'center', a: 1 }); c.restore(); }
    c.restore(); c.save(); c.translate(0, -fall * 420); if (D.look === 'phone') { box(396, -640, 1128, 738, 130, '#2a2e37'); box(420, -640, 1080, 716, 108, '#000'); box(536, 50, 848, 24, 12, D.accent); } else { raised(500, 26, 920, 74, 37, '#2b2f38', 8); box(536, 50, 848, 24, 12, '#07080a'); } c.restore(); c.restore();
  }

  /* ── JUST ANOTHER ... ── */
  function reel(t: number, D: LapScript) {
    const S = extra(D); if (D.look === 'days') { city(t, D, t < LAND ? 9 : 3); veil(0.66); } else if (S) { S.back(t, D); veil(0.72); } else beams(t, D.accent);
    if (D.look === 'trailer') for (let i = -1; i < 9; i++) { const y = i * 140 + ((t < LAND ? t * 900 : LAND * 900 + (t - LAND) * 60) % 140); for (const x of [14, 1866]) box(x, y, 40, 78, 10, 'rgba(255,255,255,.2)'); } const words = D.reel, last = words.length - 1, at = reelAt(t), stop = t >= LAND, k = out(p(t, LAND, 0.3)), end = out(p(t, LAND + 0.4, 0.4)), Z = 236, STEP = 330, open = out(p(t, TEAR, 0.25));
    slam('JUST ANOTHER', t, TEAR, 80, mix(196, 176, k), fit('JUST ANOTHER', mix(1500, 1240, k), 260), '#fff', { from: 1.35 });
    c.save(); c.beginPath(); c.roundRect(80, 350, 1760, 470 * mix(open, 1, k), 56); if (!stop) { c.fillStyle = '#0d0f14'; c.fill(); } c.clip();
    if (!stop) { for (let i = Math.max(0, Math.floor(at) - 1); i <= Math.min(last, Math.ceil(at) + 1); i++) { const off = i - at, a = clamp(1.15 - Math.abs(off) * 0.8); say(words[i], 140, 585 + off * STEP, Math.min(Z, fit(words[i], 1640, Z)), Math.abs(off) < 0.5 ? D.accent : '#fff', { a, sx: 1, s: 1 - Math.min(0.35, Math.abs(off) * 0.22) }); }
      for (const [y0, y1] of [[350, 480], [820, 690]]) { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(0,0,0,.92)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(80, Math.min(y0, y1), 1760, 130); } }
    c.restore();
    if (!stop && D.look === 'phone') { box(80, 470, 1760, 230, 46, 'rgba(255,255,255,.08)'); return; }
    if (!stop) { c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 4; c.beginPath(); c.roundRect(80, 350, 1760, 470 * open, 56); c.stroke(); c.fillStyle = D.accent; for (const [x, d] of [[62, 1], [1858, -1]]) { c.beginPath(); c.moveTo(x - d * 34, 545); c.lineTo(x + d * 34, 585); c.lineTo(x - d * 34, 625); c.fill(); } return; }
    if (D.look === 'phone' && emojis) reactions(t, LAND, D); else sparks(t, LAND, D.accent, 90); const w = words[last] + '.', z = fit(w, 1650, 460), e = Math.exp(-(t - LAND) * 6); for (let n = 4; n > 0; n--) if (e > 0.02) say(w, 80, 560 + n * 90 * e * (n % 2 ? 1 : -1), z, D.accent, { a: 0.15 }); slam(w, t, LAND, 80, 560, z, D.accent, { from: 1.3 });
    c.save(); c.globalAlpha = end; c.translate((1 - end) * -160, 0); box(80, 868, 112, 112, 28, '#10b981'); say('J', 136, 922, 84, '#04231a', { font: 'Plus Jakarta Sans', align: 'center', ls: 0 }); say('justanotherexplorer.com', 222, 924, 78, '#fff'); c.restore(); c.save(); c.globalAlpha = end; const es = fit(D.name, 420, 52), nw = wide(D.name, es) + 60; box(1840 - nw, 880, nw, 88, 44, D.accent); say(D.name, 1870 - nw, 924, es, INK); c.restore();
  }

  const more = lapScenes({
    get c() { return c; }, into: (g, draw) => { const was = c; c = g; draw(); c = was; },
    say, slam, rise, box, wide, fit, jakFit, beams, veil, history, picture, setup, claim, sparks, burst, punchline,
  });
  const extra = (D: LapScript): Scene | undefined => (more as Partial<Record<LapScript['look'], Scene>>)[D.look];
  const LOOK = {
    phone: { opening: phoneOpening, main: phoneMain }, trailer: { opening: trailerOpening, main: trailerMain }, days: { opening: daysOpening, main: daysMain }, ...more,
  };
  const rounds = new WeakMap<LapScript, LapScript[]>();
  /** The long film's shots are drawn at the times they have in the short one, so every hit, shake and cut still lands on its beat. */
  function place(time: number, D: LapScript): { t: number; D: LapScript; shot?: (t: number) => void } {
    if (D.seconds === 35 || time < DROP) return { t: time, D };
    if (time >= CHECK + MORE) return { t: time - MORE, D };
    const bar = Math.floor((time - DROP) / 2.5), q = time - DROP - bar * 2.5, [kind, n] = SHOTS[bar];
    if (!rounds.has(D)) rounds.set(D, [0, 1].map((round) => ({ ...D, round, moments: D.moments.slice(round * 3, round * 3 + 3), hits: D.hits.slice(round * 5, round * 5 + 5) })));
    const part = rounds.get(D)![Math.floor(n / 3)];
    if (kind === 'main') return { t: BARS[n % 3] + q, D: part };
    if (kind === 'hush') return { t: CHECK + q, D: part, shot: (t) => hush(t, part) };
    return { t: DROP + q, D: part, shot: (t) => proof(t, n, D.moments[n], part) };
  }
  function scene(t: number, D: LapScript) {
    const { opening, main } = LOOK[D.look], bar = Math.floor((t - DROP) / 2.5);
    if (t < DROP) opening(t, D);
    else if (t < CHECK) main(t, bar, BARS[bar], D);
    else { if (t >= TEAR) reel(t, D); if (t < TEAR + 0.44) receipt(t, D); }
  }
  const spare = [0, 1, 2].map(() => Object.assign(document.createElement('canvas'), { width: W * scale, height: H * scale }).getContext('2d', { alpha: false })!);
  spare.forEach((s) => s.scale(scale, scale));
  const SHUTTER = 1 / 120;
  // each frame is a few moments averaged, which is real motion blur
  return (ctx, script, moment, blur = 3) => {
    const { t: time, D, shot } = place(moment, script);
    ctx.save(); ctx.setTransform(ctx.canvas.width / W, 0, 0, ctx.canvas.height / H, 0, 0);
    const [a, b, d] = spare; let split = 0; now = time; HITS.forEach(([h, , s]) => { if (time >= h && time < h + 0.4) split = Math.max(split, s * Math.exp((h - time) * 15)); });
    if (time < 19.9) blur = 1; // the slow opening has nothing to smear, and phones need the rest
    for (let n = 0; n < blur; n++) {
      const t = clamp(time + (n / blur) * SHUTTER, 0, 35 - 1e-4); if (n && CUTS.some((h) => h > time && h <= t)) continue; // a cut never smears into the next shot
      c = a; c.globalAlpha = 1; let x = 0, y = 0, r = 0, punch = 0; HITS.forEach(([h, s], i) => { const q = t - h; if (q < 0 || q > 0.6) return; const k = Math.exp(-q * 13); x += s * k * Math.cos(q * 92 + i * 1.9); y += s * k * 0.8 * Math.sin(q * 81 + i * 2.7 + 1); r += s * 0.0003 * k * Math.cos(q * 60 + i); punch += s * 0.0016 * Math.exp(-q * 9); });
      c.fillStyle = INK; c.fillRect(0, 0, W, H); c.save(); c.translate(960 + x, 540 + y); c.rotate(r); c.scale(1.012 + punch, 1.012 + punch); c.translate(-960, -540); if (shot) shot(t); else scene(t, D); c.restore(); b.globalAlpha = 1 / (n + 1); b.drawImage(a.canvas, 0, 0, W, H);
    }
    b.globalAlpha = 1; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (split > 0.6) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ([['#ff0000', split], ['#00ff00', 0], ['#0000ff', -split]] as const).forEach(([col, dx]) => { d.globalCompositeOperation = 'source-over'; d.drawImage(b.canvas, dx, 0, W, H); d.globalCompositeOperation = 'multiply'; d.fillStyle = col; d.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(d.canvas, 0, 0, W, H); }); ctx.globalCompositeOperation = 'source-over'; } else ctx.drawImage(b.canvas, 0, 0, W, H);
    const v = ctx.createRadialGradient(960, 500, 620, 960, 540, 1240); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.34)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H); ctx.restore();
  };
}
