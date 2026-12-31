import type { LapScript, Moment } from './lapScript';

/** Seven more ways to tell a wallet's film. Each has a 20 second opening, three 2.5 second bars, which the 60 second film plays twice with other jokes, and its own backdrop; the receipt and the reel are shared, in lapFilm.ts. */

interface SayOptions {
  font?: string;
  ls?: number;
  align?: CanvasTextAlign;
  a?: number;
  rot?: number;
  s?: number;
  line?: number;
  from?: number;
}
/** The drawing tools of lapFilm.ts. `c` is a getter, because the canvas being drawn on changes. */
export interface Kit {
  readonly c: CanvasRenderingContext2D;
  into: (g: CanvasRenderingContext2D, draw: () => void) => void;
  say: (s: string, x: number, y: number, size: number, color: string, o?: SayOptions) => void;
  slam: (s: string, t: number, at: number, x: number, y: number, size: number, color: string, o?: SayOptions) => void;
  rise: (s: string, t: number, at: number, to: number, x: number, y: number, size: number, color: string, o?: SayOptions) => void;
  box: (x: number, y: number, w: number, h: number, r: number, color: string) => void;
  wide: (s: string, size?: number) => number;
  fit: (s: string, w?: number, max?: number) => number;
  jakFit: (s: string, w: number, max: number) => number;
  beams: (t: number, col: string, full?: boolean) => void;
  veil: (a: number) => void;
  history: (k: number, D: LapScript) => void;
  picture: (M: Moment, k: number, D: LapScript) => void;
  setup: (M: Moment) => [string, string][];
  claim: (M: Moment) => [string, string];
  sparks: (t: number, at: number, col: string, n?: number) => void;
  burst: (t: number, at: number, n: number, draw: (i: number) => void) => void;
  punchline: (t: number, s: number, claim: [string, string], one: string, two: string) => void;
}
export interface Scene {
  opening: (t: number, D: LapScript) => void;
  /** One of the three bars after the drop; s is when it starts. */
  main: (t: number, bar: number, s: number, D: LapScript) => void;
  back: (t: number, D: LapScript) => void;
  over?: (t: number, D: LapScript) => void;
  /** The words under a proof, for a style with its own lettering. */
  caption?: (t: number, from: number, a: string, b: string, D: LapScript) => void;
  /** The three words before the receipt. */
  check: (hype: boolean) => [string, string, string];
}

const W = 1920, H = 1080, INK = '#08090d', TAU = Math.PI * 2;
/** Where the openings cut: on the beats of the song. The last one is the black before the drop. */
const CUTS = [3.15, 6.92, 8.81, 11.88, 13.56, 15.46, 16.23, 17.27, 18.77, 19.4];
const ON = [0, 0.34, 0.65, 0.96, 1.28], BIG = 1.59, SMALL = 1.9;
const jak = { font: 'Plus Jakarta Sans', ls: -0.02 }, mono = { font: 'IBM Plex Mono', ls: -0.02 }, mid = { align: 'center' as const };
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), p = (t: number, from: number, len: number) => clamp((t - from) / len), mix = (a: number, b: number, k: number) => a + (b - a) * k;
const out = (k: number) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k)), io = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2), back = (k: number) => 1 + 3.2 * (k - 1) ** 3 + 2.2 * (k - 1) ** 2;
const rnd = (a: number, b = 1) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const beat = (q: number) => { let i = ON.length - 1; while (i > 0 && q < ON[i]) i--; return i; };
const good = (D: LapScript) => D.mode === 'hype';
/** Card capitals as they would be spoken: "TURNED $74 INTO $551" becomes "turned $74 into $551". */
const low = (s: string) => s.replace(/\b[A-Z]+\b/g, (w) => w.toLowerCase());
/** Which part of an opening this is (-1 before the first cut), and how long it has been on. */
const cut = (t: number) => { let i = CUTS.length - 1; while (i >= 0 && t < CUTS[i]) i--; return { i, s: i < 0 ? 0 : CUTS[i], k: t - (i < 0 ? 0 : CUTS[i]) }; };

type Face = [skin: string, top: string, hair: string, short?: boolean];
const WHO = {
  mama: ['#f0b594', '#ff8fab', '#6d4334'], boss: ['#c98d68', '#3f5277', '#20222b', true], ex: ['#f4c7a8', '#8b6fd6', '#c98a2e'], chat: ['#8f5f45', '#2fa7a0', '#15161c', true], host: ['#e9b08c', '#1c2440', '#5a3a22', true], judge: ['#e3a987', '#111318', '#e9e6df'],
} satisfies Record<string, Face>;

export function lapScenes(K: Kit) {
  const { say, slam, rise, box, fit, jakFit, picture, setup, claim, veil, beams, sparks, punchline } = K;

  /* ── shared props ── */
  const fill = (col: string | CanvasGradient) => { K.c.fillStyle = col; K.c.fillRect(-80, -80, W + 160, H + 160); };
  const disc = (x: number, y: number, r: number, col: string) => { const { c } = K; c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  const shape = (pts: number[][], col: string) => { const { c } = K; c.fillStyle = col; c.beginPath(); pts.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fill(); };
  const sky = (stops: [number, string][], x0 = 0, y0 = 0, x1 = 0, y1 = H) => { const g = K.c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([at, col]) => g.addColorStop(at, col)); fill(g); };
  const glow = (x: number, y: number, r: number, col: string) => { const g = K.c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); fill(g); };
  const at = (x: number, y: number, z: number, rot: number, draw: () => void) => { const { c } = K; c.save(); c.translate(x, y); c.rotate(rot); c.scale(z, z); draw(); c.restore(); };
  /** A small screen with the whole 1920x1080 world inside it. */
  function screen(x: number, y: number, w: number, r: number, draw: () => void, bg = '#0b0d14') { const { c } = K, z = w / W; c.save(); c.beginPath(); c.roundRect(x, y, w, H * z, r); c.clip(); c.translate(x, y); c.scale(z, z); c.fillStyle = bg; c.fillRect(0, 0, W, H); draw(); c.restore(); }
  /** What backs up each of the three facts an opening tells: the trade, the run, then every day. */
  function proof(j: number, k: number, D: LapScript) {
    const M = j === 0 ? D.moments.find((m) => m.kind === 'flip' && m.as.startsWith('BOUGHT') && m.line) : j === 1 ? D.moments.find((m) => m.kind === 'stack') ?? D.moments.find((m) => m.kind === 'streak') : undefined;
    if (M?.kind === 'flip' && M.line) picture(M, 0.45 + k * 0.55, D); else if (M) picture(M, k, D); else K.history(k, D);
  }
  /** A flat cartoon person from the chest up. x, y is the middle of the face. */
  function person(x: number, y: number, z: number, [skin, top, hair, short]: Face, mood: number, talk = 0) {
    at(x, y, z, 0, () => {
      const { c } = K; box(-120, -118, 240, short ? 150 : 270, short ? 70 : 112, hair); box(-190, 150, 380, 420, 130, top); box(-38, 90, 76, 110, 30, skin); box(-92, -92, 184, 212, 88, skin); if (short) for (const e of [-1, 1]) disc(e * 98, 14, 22, skin); c.fillStyle = hair; c.beginPath(); c.ellipse(0, -84, 100, 46, 0, 0, TAU); c.fill();
      for (const e of [-1, 1]) { disc(e * 38, 0, 12, INK); c.strokeStyle = hair; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(e * 22, mood < 0 ? -40 : -34); c.lineTo(e * 56, mood < 0 ? -26 : -32); c.stroke(); }
      if (talk > 0) { c.fillStyle = '#5b1f28'; c.beginPath(); c.ellipse(0, 62, 26, 7 + 19 * Math.abs(Math.sin(talk * 19)), 0, 0, TAU); c.fill(); }
      else { c.strokeStyle = '#5b1f28'; c.lineWidth = 9; c.beginPath(); if (mood > 0) c.arc(0, 44, 30, 0.3, Math.PI - 0.3); else c.arc(0, 90, 30, Math.PI + 0.4, -0.4); c.stroke(); }
    });
  }
  /** The wallet itself: a brown leather one with legs. */
  function critter(x: number, y: number, z: number, t: number, run: number, D: LapScript, o: { flip?: boolean; asleep?: boolean } = {}) {
    const { c } = K, hype = good(D), hop = Math.abs(Math.sin(t * 11)) * 26 * run; c.save(); c.translate(x, y - hop * z); c.scale(o.flip ? -z : z, z); c.rotate(Math.sin(t * 11) * 0.05 * run);
    c.strokeStyle = '#5a3820'; c.lineCap = 'round'; c.lineWidth = 34; for (const [i, lx] of [-110, -45, 50, 115].entries()) { const sw = Math.sin(t * 17 + i * 2.2) * 58 * run; c.beginPath(); c.moveTo(lx, 90); c.lineTo(lx + sw, 178 + hop * 0.4); c.stroke(); }
    c.lineWidth = 18; c.beginPath(); c.moveTo(-160, 20); c.quadraticCurveTo(-250, -30 + Math.sin(t * 6) * 30, -262, -120 + Math.sin(t * 6) * 26); c.stroke();
    if (hype) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; shape([[72 + Math.cos(a - 0.22) * 120, -10 + Math.sin(a - 0.22) * 120], [72 + Math.cos(a) * 214, -10 + Math.sin(a) * 200], [72 + Math.cos(a + 0.22) * 120, -10 + Math.sin(a + 0.22) * 120]], i % 2 ? '#f59e2c' : '#d97a16'); }
    box(-170, -110, 340, 220, 44, '#8b5a33'); box(-170, -110, 340, 104, 44, '#a56d40'); box(-170, -52, 340, 46, 0, '#a56d40'); c.setLineDash([14, 11]); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 4; c.beginPath(); c.roundRect(-156, -96, 312, 192, 34); c.stroke(); c.setLineDash([]);
    const blink = o.asleep || (t % 2.7) > 2.58; for (const ex of [30, 112]) { if (blink) { box(ex - 26, -14, 52, 9, 4, INK); continue; } disc(ex, -10, 31, '#fff'); disc(ex + (hype ? 7 : -9), -7, hype ? 15 : 10, INK); }
    c.strokeStyle = INK; c.lineWidth = 9; c.beginPath(); if (hype) c.arc(72, 34, 26, 0.2, Math.PI - 0.2); else c.arc(72, 66, 22, Math.PI + 0.3, -0.3); c.stroke(); if (!hype && !o.asleep) for (let i = 0; i < 3; i++) { const k = (t * 1.3 + i / 3) % 1; c.globalAlpha = 1 - k; disc(-60 - k * 90 + i * 26, -130 - k * 70, 13, '#7dd3fc'); } c.restore();
  }
  const coin = (x: number, y: number, r: number) => { disc(x, y, r, '#c98a12'); disc(x - r * 0.08, y - r * 0.08, r * 0.84, '#ffd23f'); say('$', x - r * 0.06, y, r * 1.15, '#a86f08', mid); };
  const stars = (t: number, dy = 0, stretch = 0) => { for (let i = 0; i < 150; i++) { const y = (rnd(i, 2) * 1200 + dy * (0.3 + rnd(i, 3))) % 1200 - 60, z = 2 + rnd(i, 4) * 5; box(rnd(i) * W, y, z, z + stretch * (0.3 + rnd(i, 3)), z / 2, `rgba(255,255,255,${0.35 + 0.6 * Math.abs(Math.sin(t * 0.8 + i))})`); } };
  const facts = (D: LapScript) => D.cards.slice(2, 5);

  /* ── 1. the news ── */
  function studio(t: number, D: LapScript) {
    const { c } = K, hype = good(D); sky([[0, hype ? '#0b2f3a' : '#2b0d22'], [0.6, '#0a1230'], [1, '#050817']], 0, 0, W, H); c.save(); c.translate(1420, 420); c.strokeStyle = 'rgba(140,190,255,.2)'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 560, 0, TAU); c.stroke();
    for (let i = 0; i < 7; i++) { const a = ((i / 7) * Math.PI + t * 0.35) % Math.PI; c.beginPath(); c.ellipse(0, 0, Math.abs(Math.cos(a)) * 560, 560, 0, 0, TAU); c.stroke(); const y = -480 + i * 160, w = Math.sqrt(Math.max(0, 560 ** 2 - y * y)); c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y); c.stroke(); } c.restore();
    for (let i = 0; i < 5; i++) { const x = ((i * 480 + t * 70) % 2600) - 400; shape([[x, 0], [x + 130, 0], [x - 190, H], [x - 320, H]], 'rgba(120,170,255,.06)'); }
  }
  function chyron(t: number, from: number, tag: string, head: string, D: LapScript) { // the banner that says what is going on
    const k = out(p(t, from, 0.4)), w = K.wide(tag, 46) + 64; K.c.save(); K.c.translate((1 - k) * -W, 0); box(70, 742, w, 74, 0, D.accent); say(tag, 102, 780, 46, INK); box(70, 816, 1780, 142, 0, '#f6f7fb'); say(head, 104, 888, fit(head, 1700, 92), INK); K.c.restore();
  }
  const wire = (D: LapScript) => [...D.hits.map((h) => h.join(' ')), ...(good(D) ? ['MAMA “VERY PROUD”', 'GROUP CHAT SPEECHLESS', 'EX SUDDENLY AVAILABLE'] : ['MAMA “NOT ANGRY, JUST TIRED”', 'GROUP CHAT HAS LEFT THE CHAT', 'EX “FEELS GREAT ABOUT IT”'])];
  function ticker(t: number, D: LapScript) {
    box(-60, 980, W + 120, 160, 0, '#0a0c14'); box(-60, 976, W + 120, 6, 0, D.accent); const all = wire(D), ws = all.map((s) => K.wide(s, 44) + 120), sum = ws.reduce((a, b) => a + b, 0); let x = -((t * 260) % sum); while (x < W) for (let i = 0; i < all.length && x < W; x += ws[i++]) if (x > -ws[i]) { say(all[i], x, 1026, 44, '#fff'); disc(x + ws[i] - 60, 1026, 9, D.accent); }
    box(1590, 40, 260, 78, 14, '#e11d2e'); if (t % 1.2 < 0.8) disc(1640, 79, 14, '#fff'); say('LIVE', 1672, 80, 50, '#fff');
  }
  const quote = (who: Face, words: string, by: string, t: number, s: number, mood: number, D: LapScript) => { person(560, 440, 1.75, who, mood, t - s < 1.5 ? t : 0); say('“', 1010, 330, 330, D.accent); const ws = words.split(' '), half = words.length > 11 ? Math.ceil(ws.length / 2) : ws.length, L = [ws.slice(0, half).join(' '), ws.slice(half).join(' ')].filter(Boolean), z = Math.min(...L.map((l) => fit(l, 800, 150))); L.forEach((l, i) => say(l, 1010, 440 + i * z * 1.1, z, '#fff')); chyron(t, s, 'EXCLUSIVE', by, D); };
  const news: Scene = {
    back: studio, over: ticker, check: () => ['READ', 'THE', 'RECEIPTS.'],
    opening(t, D) {
      const { i, s, k } = cut(t), hype = good(D), f = facts(D); if (i > 8) return fill('#040506'); studio(t, D);
      if (i < 0) { slam('JUST ANOTHER', t, 0.5, 960, 400, 150, '#fff', { ...mid, from: 1.2 }); slam('NEWS', t, 1.75, 960, 640, 380, D.accent, { ...mid, from: 1.3 }); }
      else if (i === 0) { beams(t, D.accent, true); slam('BREAKING', t, s, 960, 350, 285, INK, mid); slam('NEWS', t, s + 0.34, 960, 700, 380, '#fff', mid); }
      else if (i === 1) { person(520, 440, 1.75, WHO.host, 1, t); screen(960, 150, 890, 24, () => K.history(1, D)); chyron(t, s, 'BREAKING', hype ? 'LOCAL WALLET WILL NOT STOP' : 'LOCAL WALLET WILL NOT LISTEN', D); }
      else if (i === 2 || i === 3 || i === 5) { const j = i === 2 ? 0 : i === 3 ? 1 : 2; at(960, 540, 1.04 + k * 0.02, 0, () => { K.c.translate(-960, -540); fill('#0a0d18'); proof(j, p(k, 0, i === 5 ? 0.4 : 1.5), D); }); chyron(t, s, ['DEVELOPING', 'CONFIRMED', 'JUST IN'][j], j === 0 ? `WALLET ${f[0]}` : f[j], D); }
      else if (i === 4) quote(WHO.mama, hype ? 'I ALWAYS KNEW' : 'I TOLD THEM. TWICE', 'MAMA, CLOSE TO THE WALLET', t, s, hype ? 1 : -1, D);
      else if (i === 6) quote(WHO.boss, hype ? 'ARE THEY COMING IN?' : 'NEVER MET THEM', 'BOSS, AT WORK', t, s, -1, D);
      else if (i === 7) quote(WHO.ex, hype ? 'WE STILL TALK' : 'I SLEEP FINE NOW', 'EX, NOT ASKED', t, s, 1, D);
      else { veil(0.4); slam('STAY WITH US.', t, s, 960, 500, 200, '#fff', { ...mid, from: 1.1 }); }
      ticker(t, D);
    },
    main(t, bar, s, D) {
      const M = D.moments[bar], q = t - s, i = beat(q), hype = good(D);
      if (bar === 2 && q >= BIG) { // the front page
        const [a, b] = claim(M), k = out(p(q, BIG, 0.42)), { c } = K; studio(t, D); veil(0.35); at(960, 540, mix(0.08, 1, k) * (1 + (q - BIG) * 0.03), (1 - k) * 7 - 0.035, () => {
          box(-800, -520, 1624, 1070, 6, 'rgba(0,0,0,.5)'); box(-812, -535, 1624, 1070, 6, '#f3efe2'); say(D.round ? 'THE EVENING WALLET' : 'THE DAILY WALLET', 0, -452, 92, '#1a1917', mid); box(-770, -392, 1540, 6, 0, '#1a1917'); say(`${D.date}     ${D.name}`, 0, -360, 28, '#5d594e', { ...mono, ...mid }); box(-770, -330, 1540, 4, 0, '#1a1917');
          say(a, 0, -165, fit(a, 1500, 290), '#1a1917', mid); if (q >= SMALL) say(b, 0, 55, fit(b, 1460, 130), hype ? '#0d7a4e' : '#c3202f', mid); c.save(); c.translate(-770, 150); screen(0, 0, 620, 0, () => picture(M, 1, D), '#11131a'); c.restore();
          for (let j = 0; j < 26; j++) box(-110 + (j % 2) * 450, 158 + Math.floor(j / 2) * 27, 330 + rnd(j) * 90, 11, 3, '#b9b3a2');
        }); return;
      }
      if (q >= BIG) { studio(t, D); at(960, 540, 1.1, -0.03, () => { K.c.translate(-960, -540); picture(M, 1, D); }); veil(0.62); sparks(t, s + BIG, D.accent, 80); punchline(t, s, claim(M), D.accent, '#fff'); ticker(t, D); return; }
      if (bar === 0) { studio(t, D); at(960, 420, 1 + q * 0.06, 0, () => { K.c.translate(-960, -500); picture(M, p(q, 0.2, 1.2), D); }); const [n, l] = setup(M)[i < 2 ? 0 : 1]; chyron(t, s + (i < 2 ? 0 : ON[2]), l || 'BREAKING', n, D); }
      else if (bar === 1) { // four reactions at once
        const seen: [Face, string, number][] = D.round ? (hype ? [[WHO.mama, 'FRAMING IT', 1], [WHO.boss, 'SWEATING', -1], [WHO.ex, 'SORRY NOW', -1], [WHO.chat, 'AGAIN', 1]] : [[WHO.mama, 'COOKING', -1], [WHO.boss, 'RELIEVED', 1], [WHO.ex, 'THRIVING', 1], [WHO.chat, 'LMAO', 1]]) : hype ? [[WHO.mama, 'PROUD', 1], [WHO.boss, 'HIRING', 1], [WHO.ex, 'TYPING', 1], [WHO.chat, 'HOW', 1]] : [[WHO.mama, 'PRAYING', -1], [WHO.boss, 'NOT HIRING', -1], [WHO.ex, 'LAUGHING', 1], [WHO.chat, 'BRO', -1]]; fill('#04060c');
        seen.forEach(([who, word, mood], j) => { const at0 = s + ON[j]; if (t < at0) return; const x = (j % 2) * 960, y = Math.floor(j / 2) * 490, { c } = K; c.save(); c.beginPath(); c.rect(x + 6, y + 6, 948, 478); c.clip(); c.translate(x, y); fill(['#17325c', '#3b2a55', '#5a2740', '#1f4a45'][j]); person(280, 230, 1.15 + 0.35 * (1 - out(p(t, at0, 0.25))), who, mood, i >= j ? t + j : 0); say(word, 505, 250, fit(word, 410, 120), '#fff'); box(505, 340, 330 * out(p(t, at0, 0.4)), 10, 5, D.accent); c.restore(); });
      } else { const [n, l] = D.hits[i]; beams(t, D.accent, i % 2 === 0); slam(n, t, s + ON[i], 960, 430, fit(n, 1560, 430), i % 2 ? '#fff' : INK, { ...mid, from: 1.4 }); chyron(t, s + ON[i] - 0.2, 'WE CAN CONFIRM', l, D); }
      ticker(t, D);
    },
  };

  /* ── 2. the arcade game, in real pixels ── */
  const bits = new Map<string, HTMLCanvasElement>();
  function bit(s: string, col: string) { // the text about 15 pixels tall, every pixel fully on or off
    const key = col + s; let e = bits.get(key); if (e) return e; if (bits.size > 400) bits.clear(); // the score never stops changing
    const w = Math.ceil(K.wide(s, 20) + s.length * 1.1) + 4, g = Object.assign(document.createElement('canvas'), { width: w, height: 22 }).getContext('2d', { willReadFrequently: true })!; K.into(g, () => say(s, 2, 11, 20, col, { ls: 0.02 }));
    const d = g.getImageData(0, 0, w, 22); for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 110 ? 255 : 0; g.putImageData(d, 0, 0); e = g.canvas; bits.set(key, e); return e;
  }
  function pix(s: string, x: number, y: number, size: number, col: string, o: { align?: 'left' | 'center' | 'right'; w?: number; z?: number } = {}) { // size is the height of a capital
    const { c } = K, e = bit(s, col), z = Math.min(size / 14, (o.w ?? 1760) / e.width) * (o.z ?? 1), w = e.width * z; c.imageSmoothingEnabled = false; c.drawImage(e, x - (o.align === 'center' ? w / 2 : o.align === 'right' ? w : 0), y - 11 * z, w, 22 * z); c.imageSmoothingEnabled = true;
  }
  const pop = (t: number, from: number) => (t < from ? 0 : [2.2, 1.6, 1.25, 1.1, 1][Math.min(4, Math.floor((t - from) * 24))]);
  const pixels = (rows: string[], x: number, y: number, z: number, cols: Record<string, string>) => rows.forEach((r, j) => [...r].forEach((q, i) => { if (cols[q]) { K.c.fillStyle = cols[q]; K.c.fillRect(x + i * z, y + j * z, z + 0.6, z + 0.6); } }));
  const HERO = ['.########.', '#oooooooo#', '#owwoowwo#', '#owkoowko#', '#oooooooo#', '#bbbbbbbb#', '#bbbbbbbb#', '.########.'], LEGS = [['..##..##..', '..#....##.'], ['...####...', '..##..#...']];
  const BEAR = ['.##........##.', '#rr########rr#', '#rrrrrrrrrrrr#', '#rwwrrrrrrwwr#', '#rwkwrrrrwkwr#', '#rrrrr##rrrrr#', '#rrr######rrr#', '#rr#w#w#w##rr#', '#rr#######rrr#', '#rrrrrrrrrrrr#', '.#rrrrrrrrrr#.', '..##########..'];
  const HEART = ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];
  const PAL = { '#': '#0a0a12', o: '#c98a4b', b: '#8b5a33', w: '#ffffff', k: '#0a0a12', r: '#e2364f' };
  const hero = (x: number, y: number, z: number, t: number) => { pixels(HERO, x, y, z, PAL); pixels(LEGS[Math.floor(t * 12) % 2], x, y + 8 * z, z, { '#': '#8b5a33' }); };
  function space(t: number, D: LapScript, speed = 60) { fill('#070716'); for (let i = 0; i < 90; i++) { const z = 4 + Math.floor(rnd(i, 3) * 3) * 4; K.c.fillStyle = i % 7 ? '#46467e' : D.accent; K.c.fillRect(Math.floor((((rnd(i) * 2000 - t * speed * (0.3 + rnd(i, 5))) % 2000) + 2000) % 2000 / 8) * 8, Math.floor(rnd(i, 2) * 135) * 8, z, z); } }
  const scan = () => { const { c } = K; c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); for (let y = 0; y < H; y += 8) c.rect(0, y, W, 3); c.fill(); };
  const frame = (x: number, y: number, w: number, h: number, col: string, bg = '#0c0c1c') => { box(x, y, w, h, 0, col); box(x + 10, y + 10, w - 20, h - 20, 0, bg); };
  function pixPunch(t: number, s: number, [a, b]: [string, string], one: string, two: string) { if (t < s + BIG) return; pix(a, 960, 440, 330, one, { align: 'center', w: 1640, z: pop(t, s + BIG) }); if (t >= s + SMALL) pix(b, 960, 800, 120, two, { align: 'center', w: 1500, z: pop(t, s + SMALL) }); }
  function run(t: number, D: LapScript, far: number, speed: number) { // every day of the wallet is a block to jump on
    const n = Math.min(D.days.length, 448), max = Math.sqrt(Math.max(...D.days)), CW = 64, tall = (i: number) => { const v = D.days[((i % n) + n) % n]; return v ? 1 + Math.round((Math.sqrt(v) / max) * 5) : 0; }, first = Math.floor(far) - 11; space(t, D, speed);
    for (let i = first; i < first + 34; i++) { const x = 620 + (i - far) * CW, h = 2 + tall(i); for (let j = 0; j < h; j++) { const y = H - (j + 1) * CW + 20; K.c.fillStyle = j === h - 1 ? D.accent : '#2b2b52'; K.c.fillRect(x, y, CW - 5, CW - 5); K.c.fillStyle = 'rgba(255,255,255,.14)'; K.c.fillRect(x, y, CW - 5, 8); } if (tall(i) && i > far + 0.6) { const y = H - (h + 1.3) * CW + 20; box(x + 12, y, 36, 36, 0, '#ffd23f'); box(x + 24, y + 8, 10, 20, 0, '#a86f08'); } }
    const a = Math.floor(far + 0.7), y = H + 20 - (2 + mix(tall(a), tall(a + 1), clamp((far + 0.7) % 1))) * CW - 10 * 15 - Math.abs(Math.sin(far * Math.PI)) * 46; hero(590, y, 15, t);
  }
  const arcade: Scene = {
    back: (t, D) => space(t, D, 400), over: scan,
    caption: (t, from, a, b, D) => { if (t < from) return; pix(a, 960, 852, 62, '#ffffff', { align: 'center', w: 1500, z: pop(t, from) }); if (t >= from + 0.94) pix(b, 960, 930, 38, D.accent, { align: 'center', w: 1300 }); }, check: () => ['INSERT', 'COIN.', 'OR RECEIPT.'],
    opening(t, D) {
      const hype = good(D), n = Math.min(D.days.length, 448), far = n * p(t, 6.92, 10.6) ** 2; if (t >= 19.4) return fill('#040506');
      if (t < 6.92) { space(t, D); if (t < 1.75) pix('JUST ANOTHER ARCADE', 960, 540, 50, '#8a8acb', { align: 'center' }); else { pix('WALLET', 960, 300, 210, '#ffffff', { align: 'center', z: pop(t, 1.75) }); pix(hype ? 'QUEST' : 'REGRET', 960, 570, 210, D.accent, { align: 'center', z: pop(t, 1.75) }); hero(885, 720 - Math.abs(Math.sin(t * 5)) * 30, 15, t); if (t >= 3.15) { pix(`PLAYER 1   ${D.name.toUpperCase()}`, 960, 80, 46, '#ffd23f', { align: 'center' }); if (t % 1 < 0.6) pix('INSERT COIN', 960, 990, 56, '#ffffff', { align: 'center' }); } } return scan(); }
      if (t >= 17.6) { // the boss
        const on = t % 0.8 < 0.5; space(t, D); if (t < 18.77) { for (const y of [0, 900]) for (let i = -1; i < 14; i++) shape([[i * 160 + 60, y], [i * 160 + 140, y], [i * 160 + 60, y + 180], [i * 160 - 20, y + 180]], '#ffd23f'); if (on) pix('WARNING', 960, 430, 260, '#e2364f', { align: 'center' }); pix(hype ? 'THE MARKET WANTS IT BACK' : 'THE MARKET IS HUNGRY', 960, 700, 70, '#ffffff', { align: 'center' }); } else { pixels(BEAR, 960 - 14 * 25, 170, 50, PAL); pix('READY?', 960, 940, 140, '#ffffff', { align: 'center' }); } return scan();
      }
      run(t, D, far, 60 + 900 * p(t, 6.92, 10.6)); let total = D.before; for (let i = 0; i < Math.min(n, Math.ceil(far)); i++) total += D.days[i]; pix('SCORE', 60, 60, 40, '#8a8acb'); pix(`${total.toLocaleString('en-US')}${D.more}`, 60, 135, 72, '#ffffff'); pix('TRANSACTIONS', 60, 205, 30, '#8a8acb'); pix(D.name.toUpperCase(), 1860, 60, 40, D.accent, { align: 'right', w: 800 });
      for (let i = 0; i < 3; i++) pixels(HEART, 1590 + i * 95, 110, 11, { r: hype || i === 0 ? '#e2364f' : '#33335a' });
      const lines: [string, number, number][] = hype ? [['LEVEL 1', 6.92, 8.7], ['KEEP RUNNING', 8.81, 11.6], ['FASTER', 11.88, 13.5], ['BOSS AHEAD', 15.46, 17.6]] : [['LEVEL 1', 6.92, 8.7], ['WRONG WAY', 8.81, 11.6], ['TOO FAST', 11.88, 13.5], ['BOSS AHEAD', 15.46, 17.6]]; for (const [l, a, b] of lines) if (t >= a && t < b) pix(l, 960, 380, 130, '#ffffff', { align: 'center', z: pop(t, a) }); scan();
    },
    main(t, bar, s, D) {
      const M = D.moments[bar], q = t - s, i = beat(q), hype = good(D);
      if (q >= BIG) { if (bar === 1) { run(t, D, (t - 20) * 16, 700); veil(0.6); pixPunch(t, s, claim(M), D.accent, '#ffffff'); } else { fill(bar ? '#070716' : D.accent); if (bar) space(t, D, 900); pixPunch(t, s, claim(M), bar ? D.accent : INK, bar ? '#ffffff' : INK); } K.burst(t, s + BIG, 60, (j) => { const z = 16 + Math.floor(rnd(j, 14) * 4) * 8; K.c.fillStyle = bar || j % 3 ? '#ffd23f' : '#ffffff'; K.c.fillRect(-z / 2, -z / 2, z, z); }); return scan(); }
      if (bar === 0) { // one hit a beat
        const { c } = K, hurt = Math.exp(-(q - ON[i]) * 9), left = 1 - (i + 1) * 0.19, two = setup(M); fill('#171738'); c.fillStyle = '#22224e'; for (let j = 0; j < 6; j++) c.fillRect(0, 640 + j * j * 14, W, 6 + j * 3); at(0, 0, 1, 0, () => { c.translate(hype ? 0 : hurt * -60 * (i % 2 ? 1 : -1), 0); hero(240, 330, 34, hype ? t : 0); }); at(0, 0, 1, 0, () => { c.translate(hype ? hurt * 60 * (i % 2 ? 1 : -1) : 0, 0); pixels(BEAR, 1150, 200, 36, PAL); });
        for (const [x, name, hp] of [[70, D.name.toUpperCase(), hype ? 1 : left], [1110, D.round ? 'THE MARKET, AGAIN' : 'THE MARKET', hype ? left : 1]] as const) { frame(x, 50, 740, 130, '#ffffff'); pix(name, x + 34, 88, 36, '#ffffff', { w: 660 }); box(x + 34, 122, 672, 32, 0, '#33335a'); box(x + 34, 122, 672 * hp, 32, 0, hp > 0.5 ? '#34d399' : '#e2364f'); }
        c.globalAlpha = hurt; const hx = hype ? 1400 : 410; for (let j = 0; j < 8; j++) { const a = (j / 8) * TAU, d = 140 + (1 - hurt) * 260; box(hx + Math.cos(a) * d - 20, 450 + Math.sin(a) * d - 20, 40, 40, 0, '#ffd23f'); } c.globalAlpha = 1; frame(60, 830, 1800, 220, '#ffffff'); const [n, l] = i < 2 ? two[i] : D.hits[i]; pix(n, 120, l ? 905 : 940, l ? 76 : 110, D.accent, { w: 1680 }); if (l) pix(l, 120, 995, 42, '#ffffff', { w: 1680 });
      } else if (bar === 1) { run(t, D, (t - 20) * 16, 700); veil(0.35); D.hits.forEach(([n, l], j) => { if (i < j) return; const k = out(p(t, s + ON[j], 0.18)), x = mix(2000, 330, k), y = 60 + j * 196; frame(x, y, 1260, 172, '#ffd23f'); box(x + 34, y + 34, 104, 104, 0, hype ? '#ffd23f' : '#e2364f'); pix(hype ? '1UP' : '-1', x + 86, y + 86, 34, INK, { align: 'center', w: 92 }); pix(n, x + 172, y + 62, 60, '#ffffff', { w: 1040 }); pix(l, x + 172, y + 130, 32, '#8a8acb', { w: 1040 }); }); }
      else { const rows: [string, string][] = D.round ? (hype ? [['1ST', D.name.toUpperCase()], ['2ND', 'STILL NOBODY'], ['3RD', 'YOUR BOSS'], ['4TH', 'THE BANK'], ['5TH', 'SLEEP']] : [['1ST', 'STILL EVERYBODY'], ['2ND', 'THE BANK'], ['3RD', 'A GOLDFISH'], ['4TH', 'THE DOG, AGAIN'], ['LAST', D.name.toUpperCase()]]) : hype ? [['1ST', D.name.toUpperCase()], ['2ND', 'NOBODY'], ['3RD', 'YOUR EX'], ['4TH', 'THE GROUP CHAT'], ['5TH', 'THE MARKET']] : [['1ST', 'EVERYBODY ELSE'], ['2ND', 'YOUR EX'], ['3RD', 'MAMA, SOMEHOW'], ['4TH', 'THE DOG'], ['LAST', D.name.toUpperCase()]]; space(t, D, 300); pix('HIGH SCORES', 960, 110, 92, '#ffd23f', { align: 'center' }); rows.forEach(([a, b], j) => { if (i < j) return; const me = b === D.name.toUpperCase(), y = 300 + j * 158, x = mix(400, 0, out(p(t, s + ON[j], 0.15))); pix(a, 220 + x, y, 78, me ? D.accent : '#8a8acb', { w: 330 }); pix(b, 610 + x, y, 78, me ? D.accent : '#ffffff', { w: 1200 }); }); }
      scan();
    },
  };

  /* ── 3. the nature documentary ── */
  function land(t: number, D: LapScript, pan = 0, dark = 0) {
    const { c } = K, hype = good(D); if (hype) sky([[0, '#20224a'], [0.38, '#a8443f'], [0.62, '#f2a03d'], [0.7, '#ffd27a']]); else sky([[0, '#05070f'], [0.45, '#1a1230'], [0.7, '#5b1a33']]);
    if (hype) { disc(1280 - pan * 0.02, 600, 210, '#fff1c2'); } else { stars(t); disc(1770, 150, 84, '#a9a4b4'); disc(1804, 134, 79, '#0b0b1c'); }
    const cols = hype ? ['#8a3b3a', '#5a2733', '#2e1626'] : ['#2b1530', '#190e22', '#0c0813']; cols.forEach((col, j) => { c.fillStyle = col; c.beginPath(); c.moveTo(-80, H + 80); for (let x = -80; x <= W + 80; x += 40) { const u = (x + pan * (0.1 + j * 0.25)) / (520 - j * 90); c.lineTo(x, 690 + j * 95 - Math.sin(u) * 62 - Math.sin(u * 2.3 + j) * 26); } c.lineTo(W + 80, H + 80); c.fill(); });
    for (let j = 0; j < 4; j++) { const x = (((j * 640 + 200 - pan * 0.35) % 2560) + 2560) % 2560 - 300; c.strokeStyle = cols[2]; c.lineWidth = 26; c.beginPath(); c.moveTo(x, 900); c.quadraticCurveTo(x + 14, 760, x + 30, 640); c.stroke(); c.fillStyle = cols[2]; c.beginPath(); c.ellipse(x + 34, 620, 190, 48, 0, 0, TAU); c.ellipse(x - 50, 665, 100, 30, 0, 0, TAU); c.fill(); } if (dark) { c.fillStyle = `rgba(4,3,8,${dark})`; c.fillRect(-80, -80, W + 160, H + 160); }
  }
  const grass = (t: number, pan: number, tall: number, col: string) => { for (let i = 0; i < 110; i++) { const x = (((i * 19 - pan) % 2090) + 2090) % 2090 - 80, h = tall * (0.5 + rnd(i) * 0.7), b = Math.sin(t * 1.7 + i * 0.5) * 24 + (rnd(i, 2) - 0.5) * 70; shape([[x - 13, H + 40], [x + b, H + 20 - h], [x + 13, H + 40]], col); } };
  const eyes = (x: number, y: number, z: number, t: number, col: string) => { if ((t + x) % 3 < 0.14) return; for (const e of [-1, 1]) { K.c.fillStyle = col; K.c.beginPath(); K.c.ellipse(x + e * 46 * z, y, 27 * z, 19 * z, e * 0.25, 0, TAU); K.c.fill(); box(x + e * 46 * z - 5 * z, y - 16 * z, 10 * z, 32 * z, 5 * z, INK); } };
  function narrate(s: string, k: number) { const z = jakFit(s, 1500, 62), a = clamp(k * 5); K.c.save(); K.c.globalAlpha = a; K.c.font = `800 ${z}px "Plus Jakarta Sans"`; const w = K.c.measureText(s).width + 70; box(960 - w / 2, 924, w, 104, 16, 'rgba(0,0,0,.62)'); say(s, 960, 976, z, '#fff', { ...jak, ...mid }); K.c.restore(); }
  function beast(x: number, y: number, z: number, t: number) { // what follows a wallet that sells the bottom
    at(x, y, z, Math.sin(t * 9) * 0.03, () => { const bite = Math.abs(Math.sin(t * 9)) * 70; disc(-190, -210, 95, '#2a121d'); disc(190, -210, 95, '#2a121d'); box(-290, -270, 580, 560, 230, '#2a121d'); eyes(0, -90, 2, 0.5, '#ff3b5c'); box(-190, 20, 380, 90 + bite, 40, '#5c0f1f'); for (let i = 0; i < 6; i++) { const u = -170 + i * 58; shape([[u, 20], [u + 50, 20], [u + 25, 72]], '#fff'); shape([[u, 110 + bite], [u + 50, 110 + bite], [u + 25, 62 + bite]], '#fff'); } });
  }
  const wild: Scene = {
    back: (t, D) => { land(t, D, t * 300); grass(t, t * 900, 220, good(D) ? '#1a0d18' : '#06040b'); }, check: () => ['FOLLOW', 'THE', 'RECEIPTS.'],
    opening(t, D) {
      const { i, k } = cut(t), hype = good(D), f = facts(D), dark = hype ? '#1a0d18' : '#06040b', once = f[0].startsWith('TURNED') ? `It once ${low(f[0])}.` : `It ${low(f[0])}.`; if (i > 8) return fill('#040506');
      const lines = hype ? ['Somewhere out there, it is 3am.', 'A wallet wakes up. It is hungry.', once, `${low(f[1])}.`, `${low(f[2])}. And counting.`, 'It does not sleep.', 'It does not blink.', 'The others keep their distance.', 'Nobody move.'] : ['Somewhere out there, it is 3am.', 'A wallet wakes up. That was its first mistake.', once, `${low(f[1])}.`, `${low(f[2])}.`, 'It does not learn.', 'It does not listen.', 'And something has noticed.', 'Oh dear.'];
      const tidy = (s: string) => s[0].toUpperCase() + s.slice(1);
      if (i < 0) { at(960, 540, 1.12 - t * 0.02, 0, () => { K.c.translate(-960, -540); land(t, D, t * 60, 0.4); grass(t, t * 60, 150, dark); }); rise('JUST ANOTHER', t, 0.5, 3.15, 960, 330, 110, '#fff'); rise('PLANET', t, 1.75, 3.15, 960, 520, 270, '#fff'); return; }
      const near = [0, 0, 0, 0, 0, 1.7, 2.6, 0, 2.2][i];
      at(960, 540, 1 + k * 0.025, 0, () => {
        K.c.translate(-960, -540);
        if (i === 0) { land(t, D, 200 + k * 40, 0.25); for (let j = 0; j < 5; j++) if (k > 0.5 + j * 0.45) eyes(300 + j * 330, 860 + (j % 2) * 60, 0.8, t + j, '#ffe08a'); grass(t, 0, 260, dark); }
        else if (i === 1) { land(t, D, 500); critter(960, 700, 1.7, t, 0, D, { asleep: k < 0.7 }); grass(t, 0, 330, dark); }
        else if (i === 2) { land(t, D, k * 520); critter(mix(300, 1350, k / 3), 760, 1, t, 1, D); grass(t, k * 900, 170, dark); }
        else if (i === 3 || i === 4) { land(t, D, 900, 0.55); screen(330, 90, 1260, 24, () => proof(i - 2, p(k, 0, 1.2), D)); grass(t, 200, 180, dark); }
        else if (i === 7) { land(t, D, 1200, 0.3); if (hype) { critter(960, 640, 1.25, t, 0, D); for (const x of [210, 420, 1500, 1720]) eyes(x, 880, 0.7, t, '#cfd6e6'); } else { beast(960, 480, 1.25, t * 0.2); critter(1000, 850, 0.55, t, 0, D); } grass(t, 0, 200, dark); }
        else { land(t, D, 1500, 0.35); critter(960 - 60 * near, 560, near, i === 6 ? 0.5 : t, 0, D); }
      });
      if (i === 8) veil(p(k, 0.35, 0.28)); narrate(tidy(lines[i]), k);
    },
    main(t, bar, s, D) {
      const M = D.moments[bar], q = t - s, i = beat(q), hype = good(D), dark = hype ? '#1a0d18' : '#06040b';
      if (q >= BIG) { if (bar === 0) { land(t, D, t * 1500, 0.55); sparks(t, s + BIG, D.accent, 90); punchline(t, s, claim(M), '#fff', D.accent); grass(t, t * 2600, 150, dark); } else if (bar === 1) { beams(t, D.accent, true); punchline(t, s, claim(M), INK, INK); } else { land(t, D, 900, 0.6); at(960, 540, 1, 0, () => critter(0, 330, 1.1, t, 0, D)); veil(0.45); sparks(t, s + BIG, D.accent, 90); punchline(t, s, claim(M), D.accent, '#fff'); } return; }
      if (bar === 0) { // the chase
        const pan = t * 2200, z = [1.15, 1.7, 1, 1.5, 1.25][i], { c } = K; c.save(); c.translate(960, 640); c.scale(z, z); c.translate(-960, -640); land(t, D, pan); if (hype) { for (let j = 0; j < 4; j++) coin(1290 + j * 170, 800 - Math.abs(Math.sin(t * 9 + j)) * 120, 48); critter(840, 770, 1, t, 1, D); } else { beast(560, 640, 0.95, t * 1.5); critter(1180, 800, 0.72, t, 1, D); } grass(t, pan * 1.6, 170, dark); c.restore(); const [n, l] = setup(M)[i < 2 ? 0 : 1], from = s + (i < 2 ? 0 : ON[2]); slam(n, t, from, 960, 210, fit(n, 1500, 260), '#fff', { ...mid, from: 1.4 }); if (l) slam(l, t, from, 960, 400, fit(l, 1200, 84), hype ? INK : D.accent, { ...mid, from: 1.2 });
      } else if (bar === 1) { // the hidden camera
        const { c } = K; fill('#07130c'); at(960, 540, 1 + (i % 2) * 0.06, 0, () => { c.translate(-960, -540); picture(M, p(q, 0.1, 1.3), D); }); c.fillStyle = 'rgba(40,255,140,.09)'; c.fillRect(-80, -80, W + 160, H + 160); c.strokeStyle = '#d7ffe6'; c.lineWidth = 8; for (const [x, y, a, b] of [[60, 60, 1, 1], [1860, 60, -1, 1], [60, 1020, 1, -1], [1860, 1020, -1, -1]]) { c.beginPath(); c.moveTo(x + a * 120, y); c.lineTo(x, y); c.lineTo(x, y + b * 120); c.stroke(); } disc(130, 135, 20, '#ff3b4e'); say(D.round ? 'TRAIL CAM 4AM' : 'TRAIL CAM 3AM', 170, 136, 58, '#d7ffe6', mono); const [n, l] = setup(M)[i < 2 ? 0 : 1], h = [n, l].filter(Boolean).join('  '); box(0, 850, W, 130, 0, 'rgba(0,0,0,.66)'); say(h, 960, 916, fit(h, 1700, 88), '#fff', mid);
      } else { // the field guide
        const rows: [string, string][] = [['SPECIES', D.name], ['SEEN', D.hits[0].join(' ')], ['ALSO', D.hits[1].join(' ')], ...(D.round ? [['HABITAT', hype ? 'THE CHART' : 'THE VERY TOP'], ['CALL', hype ? '“ONE MORE”' : '“IT WILL BOUNCE”']] : [['DIET', hype ? 'GREEN CANDLES' : 'RED CANDLES'], ['FEARS', hype ? 'NOTHING' : 'MONDAYS. ALSO TUESDAYS']]) as [string, string][]]; land(t, D, 300, 0.5); at(960, 540, 1, -0.012, () => { box(-862, -458, 1740, 940, 20, 'rgba(0,0,0,.5)'); box(-880, -480, 1740, 940, 20, '#f1e9d2'); box(-830, -430, 640, 840, 12, hype ? '#dcae5f' : '#6f3a4b'); critter(-505, 0, 1.15, t, 0.5, D); say(hype ? 'APEX WALLET' : 'LESSER WALLET', -510, 345, hype ? 72 : 62, hype ? '#241a10' : '#f1e9d2', mid); rows.forEach(([a, b], j) => { if (i < j) return; const y = -360 + j * 178; say(a, -130, y, 40, '#8a7a55', mono); slam(b, t, s + ON[j], -130, y + 66, fit(b, 920, 76), '#241a10', { from: 1.15 }); }); });
      }
    },
  };

  /* ── 4. the courtroom ── */
  function wood(t: number, D: LapScript) { const { c } = K; sky([[0, '#3a2415'], [0.7, '#24150c'], [1, '#120a06']]); for (let i = 0; i < 9; i++) { box(i * 220 - 20, 90, 200, 720, 10, 'rgba(0,0,0,.22)'); box(i * 220 - 8, 102, 176, 696, 8, 'rgba(255,214,160,.045)'); } box(-60, 840, W + 120, 16, 0, '#b98a3e'); glow(960 + Math.sin(t * 0.4) * 80, 200, 1100, good(D) ? 'rgba(52,211,153,.16)' : 'rgba(255,59,92,.18)'); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-80, 856, W + 160, 330); }
  function gavel(x: number, y: number, z: number, t: number, hit: number) { // comes down exactly on the hit
    const d = t - hit, a = d < 0 ? -0.95 * io(clamp(-d / 0.3)) : -0.95 * io(clamp((d - 0.16) / 0.5)) * 0.5; at(x, y, z, 0, () => { box(-200, 170, 400, 60, 18, '#5d3216'); box(-170, 150, 340, 36, 12, '#7d4721'); if (d >= 0 && d < 0.35) for (let i = 0; i < 9; i++) { const g = Math.PI + (i / 8) * Math.PI, r = 210 + d * 700; at(Math.cos(g) * r, 150 + Math.sin(g) * r * 0.6, 1, g, () => box(-34, -7, 68, 14, 7, `rgba(255,220,150,${1 - d / 0.35})`)); } K.c.translate(430, 130); K.c.rotate(-a); K.c.translate(-430, -130); box(60, 40, 520, 46, 22, '#8c5527'); box(-105, -65, 210, 215, 26, '#a0632f'); box(-118, -38, 236, 28, 8, '#d3a047'); box(-118, 88, 236, 28, 8, '#d3a047'); }); }
  function exhibit(letter: string, words: string, j: number, k: number, D: LapScript) { at(960, 500, 1 + 0.2 * (1 - out(p(k, 0, 0.35))) + k * 0.012, [-0.035, 0.03, -0.02][j], () => { box(-640, -420, 1300, 900, 10, 'rgba(0,0,0,.5)'); box(-660, -440, 1300, 900, 10, '#f3ecda'); K.c.save(); K.c.translate(-615, -395); screen(0, 0, 1210, 6, () => proof(j, p(k, 0.1, 1.2), D)); K.c.restore(); say(words, -10, 375, fit(words, 1160, 92), '#2a2018', mid); box(330, -480, 400, 110, 8, D.accent); say(`EXHIBIT ${letter}`, 530, -424, 58, INK, mid); }); }
  function bang(x: number, y: number, r: number, col: string, t: number) { const pts = Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * TAU + 0.05, d = i % 2 ? r * 0.72 : r * (0.95 + 0.12 * rnd(i, Math.floor(t * 10))); return [x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d * 0.8]; }); shape(pts, col); }
  const court: Scene = {
    back: wood, check: (hype) => ['THE', 'VERDICT:', hype ? 'NOT GUILTY.' : 'GUILTY.'],
    opening(t, D) {
      const { i, s, k } = cut(t), hype = good(D), f = facts(D); if (i > 8) return fill('#040506'); wood(t, D);
      if (i < 0) { at(960, 560, 1 + t * 0.015, -0.02, () => { box(-520, -470, 1060, 1100, 6, 'rgba(0,0,0,.45)'); box(-540, -490, 1060, 1100, 6, '#f3ecda'); say('IN THE COURT OF', -10, -400, 44, '#5d5140', { ...mono, ...mid }); say('PUBLIC OPINION', -10, -320, 96, '#2a2018', mid); box(-440, -240, 860, 5, 0, '#2a2018'); if (t > 0.9) say('THE GROUP CHAT', -10, -130, 84, '#2a2018', mid); if (t > 1.3) say('v.', -10, -30, 60, '#5d5140', { ...mono, ...mid }); if (t > 1.75) say(D.name, -10, 80, fit(D.name, 860, 96), hype ? '#0d7a4e' : '#c3202f', mid); for (let j = 0; j < 7; j++) box(-440, 200 + j * 44, 860 - rnd(j) * 240, 12, 4, '#cfc4aa'); }); return; }
      if (i === 0) { gavel(900, 760, 1.05, t, s); slam('ALL RISE.', t, s, 960, 220, 250, '#fff', mid); }
      else if (i < 4) exhibit('ABC'[i - 1], f[i - 1], i - 1, k, D);
      else if (i === 4) { person(480, 470, 1.8, WHO.mama, hype ? 1 : -1, k < 1.4 ? t : 0); box(160, 800, 660, 400, 14, '#6b3f1d'); box(140, 780, 700, 44, 10, '#8c5527'); say('MAMA', 490, 920, 96, '#ffd9a0', mid); const L = hype ? ['“SUCH A', 'GOOD CHILD.”'] : ['“I RAISED IT', 'BETTER.”']; L.forEach((l, j) => slam(l, t, s + j * 0.34, 940, 420 + j * 160, fit(l, 880, 150), '#fff', { from: 1.15 })); }
      else if (i === 5) { bang(960, 520, 620, D.accent, t); slam('OBJECTION!', t, s, 960, 520, 230, INK, { ...mid, rot: -0.05 }); }
      else if (i === 6) { person(960, 300, 1.35, WHO.judge, -1); gavel(960, 700, 0.8, t, s + 0.3); box(-60, 900, W + 120, 300, 0, '#4a2c15'); slam('OVERRULED.', t, s + 0.3, 960, 975, 150, '#fff', mid); }
      else { const jury = Object.values(WHO); for (let j = 0; j < 12; j++) person(210 + (j % 6) * 300, 330 + Math.floor(j / 6) * 340, 0.82, jury[(j * 5 + 2) % 6] as Face, (j * 7) % 3 ? -1 : 1, i === 7 && (j * 3 + Math.floor(t * 3)) % 4 === 0 ? t : 0); if (i === 8) veil(0.62); if (i === 7) { box(-60, 905, W + 120, 240, 0, 'rgba(0,0,0,.6)'); slam('THE JURY WILL DECIDE.', t, s, 960, 985, 110, '#fff', { ...mid, from: 1.15 }); } else { slam('HAVE YOU REACHED', t, s, 960, 430, 160, '#fff', { ...mid, from: 1.15 }); slam('A VERDICT?', t, s, 960, 640, 240, D.accent, { ...mid, from: 1.15 }); } }
    },
    main(t, bar, s, D) {
      const M = D.moments[bar], q = t - s, i = beat(q), hype = good(D), { c } = K;
      if (q >= BIG) { if (bar === 1) { wood(t, D); at(960, 540, 1.1, 0.03, () => { c.translate(-960, -540); picture(M, 1, D); }); veil(0.62); punchline(t, s, claim(M), D.accent, '#fff'); } else { beams(t, D.accent, true); if (bar === 0) bang(960, 430, 900, 'rgba(255,255,255,.18)', t); punchline(t, s, claim(M), INK, INK); } sparks(t, s + BIG, bar === 1 ? D.accent : INK, 60); return; }
      if (bar === 0) { wood(t, D); if (i >= 2) { at(960, 540, mix(1.4, 1, out(p(q, ON[2], 0.3))), 0, () => { c.translate(-960, -540); fill('#120a06'); picture(M, p(q, ON[2], 0.74), D); }); return; } gavel(1240, 600, 1.02, t, s + ON[i]); const [n, l] = setup(M)[i]; slam(n, t, s + ON[i], 90, l ? 440 : 540, fit(n, 940, 330), '#fff', { from: 1.4 }); if (l) say(l, 90, 660, fit(l, 940, 84), D.accent); }
      else if (bar === 1) { wood(t, D); at(960, 540, 1, -0.012, () => { box(-812, -505, 1660, 1060, 8, 'rgba(0,0,0,.45)'); box(-832, -525, 1660, 1060, 8, '#f3ecda'); say(D.round ? (hype ? 'MORE GOOD CHARACTER' : 'FURTHER CHARGES') : hype ? 'THE GOOD CHARACTER OF THE WALLET' : 'THE CHARGES', 0, -440, hype && !D.round ? 62 : 84, '#2a2018', mid); D.hits.forEach(([n, l], j) => { if (i < j) return; const y = -300 + j * 168, k = out(p(t, s + ON[j], 0.16)); box(-770, y + 82, 1540, 4, 0, '#d8cdb2'); say(`${j + 1}.`, -770, y, 54, '#8b7c5f', mono); say(n, -680, y, fit(n, 560, 92), '#2a2018'); say(l, -90, y, fit(l, 470, 56), '#5d5140'); at(600, y, mix(2.4, 1, k), -0.09, () => { const w = hype ? 'TRUE' : 'GUILTY', col = hype ? '#15804f' : '#c3202f'; c.strokeStyle = col; c.lineWidth = 9; c.beginPath(); c.roundRect(-165, -56, 330, 112, 14); c.stroke(); say(w, 0, 0, 72, col, mid); }); }); }); }
      else { const jury = Object.values(WHO); wood(t, D); for (let j = 0; j < 5; j++) { const x = 210 + j * 375, up = i >= j ? back(p(t, s + ON[j], 0.2)) : 0; person(x, 330, 1, jury[(j * 2 + (j > 2 ? 1 : 0)) % 6] as Face, hype ? 1 : -1); box(x - 160, 1100 - up * 520, 320, 230, 16, D.accent); box(x - 14, 1330 - up * 520, 28, 400, 6, '#8c5527'); say(D.round ? (hype ? 'ICON' : 'YIKES') : hype ? 'FREE' : 'NOPE', x, 1215 - up * 520, 96, INK, mid); } box(-60, 960, W + 120, 200, 0, '#4a2c15'); box(-60, 950, W + 120, 14, 0, '#b98a3e'); }
    },
  };

  /* ── 5. the launch ── */
  function rocket(x: number, y: number, z: number, rot: number, burn: number, t: number, D: LapScript) {
    at(x, y, z, rot, () => { const { c } = K; if (burn) for (const [w, h, col] of [[96, 420, '#ff7a1a'], [64, 300, '#ffd23f'], [32, 170, '#fff']] as const) { const f = h * burn * (0.8 + 0.3 * Math.sin(t * 61 + w)); shape([[-w, 250], [w, 250], [w * 0.4, 250 + f * 0.7], [0, 250 + f], [-w * 0.4, 250 + f * 0.7]], col); }
      shape([[-110, 60], [-230, 270], [-100, 230]], D.accent); shape([[110, 60], [230, 270], [100, 230]], D.accent); c.fillStyle = '#eef1f7'; c.beginPath(); c.moveTo(0, -360); c.bezierCurveTo(130, -230, 130, -60, 112, 250); c.lineTo(-112, 250); c.bezierCurveTo(-130, -60, -130, -230, 0, -360); c.fill(); c.fillStyle = D.accent; c.beginPath(); c.moveTo(0, -360); c.bezierCurveTo(60, -308, 88, -262, 103, -214); c.lineTo(-103, -214); c.bezierCurveTo(-88, -262, -60, -308, 0, -360); c.fill(); disc(0, -70, 76, '#aab3c5'); disc(0, -70, 60, '#13203f'); for (const e of [-22, 24]) { disc(e, -74, 15, '#fff'); disc(e + (good(D) ? 4 : -5), -72, 7, INK); } box(-84, 60, 168, 12, 6, '#c3cad8'); say('J', 0, 150, 110, '#c3cad8', mid); });
  }
  const smoke = (x: number, y: number, t: number, n: number, k: number, col = '236,240,248') => { for (let i = 0; i < n; i++) { const u = (t * 0.7 + rnd(i, 6)) % 1, d = (rnd(i) - 0.5) * 2; disc(x + d * (120 + 900 * u * k), y - rnd(i, 7) * 120 * u - u * 60, (50 + 150 * u) * k, `rgba(${col},${(1 - u) * 0.55})`); } };
  function pad(t: number, D: LapScript, burn: number) { sky([[0, '#050a1c'], [0.7, '#16244d'], [1, '#33406e']]); stars(t); glow(960, 900, 900, burn ? 'rgba(255,150,50,.5)' : 'rgba(120,160,255,.16)'); const { c } = K; c.strokeStyle = '#0a0f22'; c.lineWidth = 16; for (let y = 180; y < 940; y += 110) { c.beginPath(); c.moveTo(1190, y); c.lineTo(1330, y + 110); c.moveTo(1330, y); c.lineTo(1190, y + 110); c.stroke(); } box(1180, 160, 22, 800, 0, '#0a0f22'); box(1320, 160, 22, 800, 0, '#0a0f22'); box(1080, 330, 120, 24, 0, '#0a0f22'); disc(1261, 150, 14, t % 1 < 0.5 ? '#ff3b4e' : '#5a1620'); rocket(960 + (burn ? Math.sin(t * 90) * 5 : 0), 640, 1.05, 0, burn, t, D); if (burn) smoke(960, 990, t, 50, 1); box(-60, 950, W + 120, 200, 0, '#0a0f22'); if (burn) smoke(960, 1010, t + 3, 40, 1.1); }
  function console_(t: number) { sky([[0, '#06101a'], [1, '#02060b']]); const { c } = K; c.strokeStyle = 'rgba(90,200,255,.1)'; c.lineWidth = 2; for (let x = 0; x <= W; x += 80) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } for (let y = 0; y <= H; y += 80) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } const y = (t * 260) % (H + 200) - 100; box(-60, y, W + 120, 4, 0, 'rgba(90,200,255,.22)'); }
  const clock = (t: number, D: LapScript) => { const left = Math.max(0, 20 - t), s = `T-00:00:${left.toFixed(2).padStart(5, '0')}`; box(60, 44, 560, 96, 12, 'rgba(0,0,0,.6)'); say(s, 90, 94, 60, left < 3 ? '#ff5b4e' : D.accent, mono); };
  const poll = (who: Face, name: string, says: string, ok: boolean, t: number, s: number) => { console_(t); person(520, 470, 1.9, who, ok ? 1 : -1, t - s < 0.5 ? t : 0); say(name, 960, 370, fit(name, 860, 150), '#fff'); const z = fit(says, 740, 210), w = K.wide(says, z) + 90; at(960 + w / 2, 620, mix(1.6, 1, out(p(t, s + 0.12, 0.25))), 0, () => { box(-w / 2, -130, w, 260, 28, ok ? '#34d399' : '#ff3b5c'); say(says, 0, 4, z, INK, mid); }); };
  function moon(D: LapScript, t: number) { fill('#04060f'); stars(t); disc(1560, 230, 120, '#3b82c4'); disc(1520, 210, 44, '#58b368'); disc(1600, 270, 34, '#58b368'); const { c } = K; c.fillStyle = '#c9ccd6'; c.beginPath(); c.ellipse(960, 1500, 1700, 760, 0, 0, TAU); c.fill(); for (let i = 0; i < 12; i++) { c.fillStyle = '#a4a8b6'; c.beginPath(); c.ellipse(80 + i * 165, 850 + rnd(i) * 170 + Math.abs(i - 5.5) * 9, 40 + rnd(i, 2) * 60, 12 + rnd(i, 2) * 16, 0, 0, TAU); c.fill(); } glow(960, 800, 800, good(D) ? 'rgba(52,211,153,.14)' : 'rgba(255,59,92,.16)'); }
  const launch: Scene = {
    back: (t, D) => { fill('#050817'); stars(t, t * 1500, 90); glow(960, 1100, 1000, good(D) ? 'rgba(52,211,153,.3)' : 'rgba(255,59,92,.3)'); }, check: () => ['HOUSTON,', 'WE HAVE', 'RECEIPTS.'],
    opening(t, D) {
      const { i, s, k } = cut(t), hype = good(D), f = facts(D); if (t >= 19.85) return fill('#040506');
      if (i < 0) { at(960, 540, 1.08 - t * 0.015, 0, () => { K.c.translate(-960, -540); pad(t, D, 0); }); rise('DESTINATION:', t, 0.5, 3.15, 420, 400, 74, '#fff'); rise(hype ? 'MOON' : 'UNKNOWN', t, 1.75, 3.15, 420, 530, hype ? 200 : 120, D.accent); }
      else if (i === 0) { console_(t); slam('ALL STATIONS,', t, s, 960, 440, 170, '#fff', { ...mid, from: 1.2 }); slam('REPORT.', t, s + 0.6, 960, 660, 230, D.accent, { ...mid, from: 1.2 }); }
      else if (i === 1) poll(WHO.mama, 'MAMA', hype ? 'GO.' : 'PLEASE DON’T.', hype, t, s);
      else if (i === 2 || i === 3 || i === 4) { const j = i - 2; console_(t); screen(430, 160, 1060, 18, () => proof(j, p(k, 0, 1.2), D), '#04101a'); say(['TRAJECTORY', 'TRACK RECORD', 'FUEL'][j], 960, 830, 48, '#5ac8ff', { ...mono, ...mid }); slam(f[j], t, s, 960, 935, fit(f[j], 1640, 130), '#fff', { ...mid, from: 1.1 }); }
      else if (i === 5) poll(WHO.boss, 'BOSS', 'NO ANSWER', false, t, s);
      else if (i === 6) poll(WHO.chat, 'GROUP CHAT', hype ? 'SEND IT' : 'LOL SEND IT', true, t, s);
      else if (i === 7) at(960, 900, 1.5 + k * 0.1, 0, () => { K.c.translate(-960, -900); pad(t, D, 0.4 + 0.6 * p(k, 0, 0.9)); });
      else { pad(t, D, 1); veil(0.5); const n = Math.ceil(20 - t), z = 1 - (20 - t - (n - 1)); say(String(n), 960, 540, 760 * (1.25 - 0.25 * out(z * 1.4)), '#fff', mid); }
      if (i !== 0) clock(t, D);
    },
    main(t, bar, s, D) {
      const M = D.moments[bar], q = t - s, i = beat(q), hype = good(D), { c } = K;
      if (q >= BIG) { if (bar === 1) { console_(t); at(960, 540, 1.1, -0.03, () => { c.translate(-960, -540); picture(M, 1, D); }); veil(0.62); punchline(t, s, claim(M), D.accent, '#fff'); } else if (bar === 0) { beams(t, D.accent, true); at(960, 540, 1, 0, () => rocket(0, mix(700, -1500, p(q, BIG, 0.9)), 1.3, hype ? 0 : Math.sin(t * 9) * 0.5, 1, t, D)); punchline(t, s, claim(M), INK, INK); } else { launch.back(t, D); punchline(t, s, claim(M), D.accent, '#fff'); } sparks(t, s + BIG, bar === 0 ? INK : D.accent, 80); return; }
      if (bar === 0) { // up through the sky, or roughly up
        const up = p(q, 0, BIG); sky([[0, up < 0.5 ? '#2f7fd0' : '#070d26'], [1, up < 0.5 ? '#9fd4ff' : '#1c3f86']]); if (up > 0.4) stars(t, t * 2200, 120); for (let j = 0; j < 9; j++) { const y = ((rnd(j, 5) * 1500 + t * 2400) % 1700) - 300, x = rnd(j, 6) * W; c.globalAlpha = 0.8 * (1 - up); for (const [dx, r] of [[-90, 60], [0, 90], [95, 66]]) disc(x + dx, y, r, '#fff'); } c.globalAlpha = 1; const x = hype ? 1450 : 1400 + Math.sin(t * 11) * 130; smoke(x, 1010, t * 3, 30, 0.7, hype ? '255,255,255' : '70,70,84'); rocket(x, 560 + Math.sin(t * 50) * 6, 1.1, hype ? 0.04 : Math.sin(t * 8) * 0.6, 1, t, D); const [n, l] = i < 2 ? setup(M)[i] : D.hits[i]; slam(n, t, s + ON[i], 90, 450, fit(n, 1000, 330), '#fff', { from: 1.35 }); if (l) { const z = fit(l, 900, 84); box(80, 610, K.wide(l, z) + 60, z + 48, 14, INK); say(l, 110, 634 + z / 2, z, D.accent); }
      } else if (bar === 1) { console_(t); D.hits.forEach(([n, l], j) => { if (i < j) return; const big = j === 4, x = big ? 60 : 60 + (j % 2) * 910, y = big ? 744 : 60 + Math.floor(j / 2) * 342, w = big ? 1800 : 890, k = out(p(t, s + ON[j], 0.2)), hot = i === j; at(x + w / 2, y + 160, mix(1.2, 1, k), 0, () => { box(-w / 2, -160, w, 318, 20, hot ? D.accent : '#0c1c2a'); say(n, 0, -40, fit(n, w - 100, 170), hot ? INK : '#fff', mid); say(l, 0, 92, fit(l, w - 260, 56), hot ? INK : '#5ac8ff', mid); disc(w / 2 - 44, -116, 14, hot ? INK : hype ? '#34d399' : '#ff3b5c'); }); }); }
      else if (hype) { moon(D, t); const y = mix(-200, 560, out(p(q, 0, 0.9))); rocket(1240, y, 0.95, 0, q < 0.9 ? 0.7 : 0, t, D); if (q < 1) smoke(1240, 800, t * 2, 24, 0.7, '210,214,226'); if (q >= ON[3]) { const k = back(p(q, ON[3], 0.25)); box(560, 860 - 560 * k, 18, 560 * k, 6, '#eef1f7'); if (k > 0.6) { box(578, 300, 420, 230, 4, D.accent); say(D.name, 788, 414, fit(D.name, 370, 74), INK, mid); } } say(D.round ? (i < 3 ? 'SECOND LANDING TODAY' : 'STILL NOT TIRED') : i < 3 ? 'WE ARE GO FOR LANDING' : 'ONE SMALL STEP', 100, 130, 88, '#fff'); }
      else { sky([[0, '#1a1030'], [1, '#d0533a']]); const k = p(q, 0, ON[3]) ** 1.6, x = mix(300, 1120, k), y = mix(60, 800, k); box(-60, 930, W + 120, 300, 0, '#1a0d14'); if (q < ON[3]) { smoke(x - 90, y - 120, t * 2, 26, 0.6, '60,56,70'); rocket(x, y, 0.9, 2.5, 0.8, t, D); say(D.round ? (i < 1 ? 'SAME PROBLEM' : 'BIGGER PROBLEM') : i < 1 ? 'SMALL PROBLEM' : 'BIG PROBLEM', 960, 1006, 110, '#fff', mid); } else { const e = q - ON[3]; for (const [r, col] of [[620, '#ff7a1a'], [430, '#ffd23f'], [230, '#fff']] as const) disc(1120, 880, r * out(clamp(e / 0.3)), col); smoke(1120, 860, t * 2, 40, 1, '60,56,70'); slam('IT LANDED.', t, s + ON[3], 700, 200, 210, '#fff', mid); if (q >= ON[4]) say(D.round ? 'AGAIN' : 'SORT OF', 700, 370, 100, '#fff', mid); } }
    },
  };

  /* ── 6. the old computer ── */
  const GREY = '#c6c6c6';
  function bevel(x: number, y: number, w: number, h: number, inn = false) { box(x, y, w, h, 0, inn ? '#7d7d7d' : '#fff'); box(x + 5, y + 5, w - 5, h - 5, 0, inn ? '#fff' : '#5c5c5c'); box(x + 5, y + 5, w - 10, h - 10, 0, GREY); }
  function pane(x: number, y: number, w: number, h: number, title: string, draw: (x: number, y: number, w: number, h: number) => void, D: LapScript, on = true) { bevel(x, y, w, h); box(x + 10, y + 10, w - 20, 58, 0, on ? (good(D) ? '#0b6b4b' : '#8f1230') : '#7d7d7d'); say(title, x + 28, y + 40, jakFit(title, w - 140, 34), '#fff', jak); bevel(x + w - 64, y + 16, 46, 46); say('×', x + w - 41, y + 38, 42, INK, mid); draw(x + 10, y + 68, w - 20, h - 78); }
  const btn = (x: number, y: number, w: number, s: string) => { bevel(x, y, w, 68); say(s, x + w / 2, y + 34, 34, INK, { ...jak, ...mid }); };
  /** A small warning window: a round sign, one or two lines and a button. */
  const alertBox = (x: number, y: number, title: string, a: string, b: string, D: LapScript, on = true) => pane(x, y, 820, 330, title, (u, v, w) => { disc(u + 92, v + 90, 52, good(D) ? '#0d9f6e' : '#d3142f'); say(good(D) ? '!' : '×', u + 92, v + 90, good(D) ? 78 : 92, '#fff', mid); say(a, u + 176, v + (b ? 66 : 90), jakFit(a, w - 210, 52), INK, jak); if (b) say(b, u + 176, v + 126, jakFit(b, w - 210, 40), '#444', jak); btn(u + w / 2 - 100, v + 168, 200, 'OK'); }, D, on);
  function desk(t: number, D: LapScript) {
    fill('#157a7c'); const { c } = K; for (const [i, name] of ['Taxes', 'Sleep', 'Plan', good(D) ? 'Lambo' : 'Lambo (old)'].entries()) { const y = 50 + i * 200; box(76, y, 96, 78, 6, i ? '#ffd96b' : '#f4f4f4'); if (i) box(76, y - 14, 44, 20, 5, '#ffd96b'); else for (let j = 0; j < 4; j++) box(90, y + 14 + j * 15, 66, 6, 0, '#9aa'); say(name, 124, y + 112, jakFit(name, 190, 34), '#fff', { ...jak, ...mid }); }
    bevel(-10, 1000, W + 20, 100); bevel(16, 1012, 190, 58); shape([[36, 1026], [62, 1022], [62, 1040], [36, 1040]], '#e2364f'); shape([[66, 1021], [92, 1018], [92, 1040], [66, 1040]], '#34d399'); shape([[36, 1044], [62, 1044], [62, 1060], [36, 1057]], '#3b82f6'); shape([[66, 1044], [92, 1044], [92, 1064], [66, 1061]], '#ffd23f'); say('Start', 108, 1042, 36, INK, jak); bevel(1690, 1012, 214, 58, true); const mins = 180 + Math.floor(t * 3); c.save(); say(`0${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')} AM`, 1797, 1042, 34, INK, { ...jak, ...mid }); c.restore();
  }
  const POPS = 40, popAt = (i: number) => 6.92 + 10.6 * ((i * 4) / 160) ** 0.5; // every fourth tick in lap-days.aac
  function alerts(D: LapScript): [string, string, string][] {
    const real = D.hits.map(([n, l]): [string, string, string] => ['wallet.exe', n, l]), jokes: [string, string, string][] = good(D)
      ? [['Mama.exe', 'Eat something', ''], ['wallet.exe', 'Too much winning', 'Close some wins?'], ['Boss.exe', 'Boss is not responding', 'You are not responding'], ['Sleep.dll', 'Sleep was not found', ''], ['Chat', 'send the wallet', ''], ['Memory', 'Memory full of wins', ''], ['Ex.exe', 'Ex wants to connect', 'Allow?']]
      : [['Mama.exe', 'Mama is worried', ''], ['wallet.exe', 'Are you sure?', 'You said yes last time'], ['Plan.txt', 'Plan is empty', ''], ['Sleep.dll', 'Sleep was not found', ''], ['Chat', 'bro', ''], ['Luck.dll', 'Luck is missing', 'Reinstall luck?'], ['Undo', 'Cannot undo', 'It is on chain']];
    return Array.from({ length: POPS }, (_, i) => (i % 2 ? jokes[(i >> 1) % jokes.length] : real[(i >> 1) % real.length]));
  }
  const hourglass = (x: number, y: number, t: number) => at(x, y, 1, Math.floor(t * 2) % 2 ? Math.PI * io(clamp((t * 2 % 1) * 2)) : 0, () => { shape([[-44, -64], [44, -64], [0, 0]], '#fff'); shape([[-44, 64], [44, 64], [0, 0]], '#fff'); shape([[-26, 58], [26, 58], [0, 20]], INK); box(-54, -78, 108, 16, 4, INK); box(-54, 62, 108, 16, 4, INK); });
  function crash(t: number, D: LapScript) { fill(good(D) ? '#0b7a53' : '#0a2fb8'); const { c } = K; c.fillStyle = 'rgba(255,255,255,.04)'; for (let y = (t * 60) % 12 - 12; y < H; y += 12) c.fillRect(-60, y, W + 120, 5); }
  const desktop: Scene = {
    back: (t, D) => crash(t, D), check: () => ['OPEN', 'RECEIPTS', '.EXE'],
    opening(t, D) {
      const hype = good(D), { c } = K; if (t >= 19.4) return fill('#040506');
      if (t < 1.75) { fill('#000'); ['JUST ANOTHER BIOS', 'Checking wallet ........ OK', `User: ${D.name}`, `Transactions: ${(D.before + D.days.reduce((a, b) => a + b, 0)).toLocaleString('en-US')}${D.more}`, hype ? 'Checking fear .......... not found' : 'Checking plan .......... not found', 'Starting up'].forEach((l, i) => { if (t > 0.2 + i * 0.22) say(l, 90, 130 + i * 92, 54, i ? '#cfd3da' : D.accent, mono); }); if (t % 0.5 < 0.3) box(90, 690, 34, 60, 0, '#cfd3da'); return; }
      if (t >= 18.77) { crash(t, D); say(hype ? ':)' : ':(', 150, 300, 340, '#fff', jak); say(hype ? 'Your wallet ran into too many wins.' : 'Your wallet ran into a problem.', 150, 620, 88, '#fff', jak); say(hype ? 'It will now show off.' : 'The problem was you.', 150, 750, 60, 'rgba(255,255,255,.8)', jak); return; }
      desk(t, D); const lag = t >= 17.6;
      if (t >= 3.15) { const k = out(p(t, 3.15, 0.25)); at(1060, 470, mix(0.6, 1, k), 0, () => pane(-560, -330, 1120, 640, 'wallet.exe', (x, y, w) => { say(hype ? 'Loading a very good wallet' : 'Loading a wallet. Sorry.', x + 60, y + 90, jakFit(hype ? 'Loading a very good wallet' : 'Loading a wallet. Sorry.', w - 120, 72), INK, jak); say(D.name, x + 60, y + 190, jakFit(D.name, w - 120, 52), '#444', jak); bevel(x + 60, y + 270, w - 120, 96, true); const n = Math.floor(p(t, 3.3, 3.5) * 24); for (let i = 0; i < n; i++) box(x + 78 + i * 39.6, y + 286, 32, 64, 0, hype ? '#0d9f6e' : '#d3142f'); say(`${Math.round(p(t, 3.3, 3.5) * 100)}%`, x + 60, y + 450, 60, INK, jak); }, D, t < 6.92)); }
      const list = alerts(D); let shown = 0; while (shown < POPS && t >= popAt(shown)) shown++; for (let i = 0; i < shown; i++) { const k = back(p(t, popAt(i), 0.12)), [a, b, d] = list[i], x = i < 12 ? 200 + ((i * 83) % 820) + (i % 3) * 60 : rnd(i, 31) * 1160 - 40, y = i < 12 ? 40 + ((i * 97) % 560) : rnd(i, 32) * 720 - 40; at(x + 410, y + 165, mix(0.7, 1, k), 0, () => alertBox(-410, -165, a, b, d, D, i === shown - 1)); }
      if (lag) { c.fillStyle = 'rgba(200,210,220,.55)'; c.fillRect(-60, -60, W + 120, H + 120); hourglass(960, 480, t); say('(Not responding)', 960, 660, 90, INK, { ...jak, ...mid }); }
    },
    main(t, bar, s, D) {
      const M = D.moments[bar], q = t - s, i = beat(q), hype = good(D), { c } = K;
      if (q >= BIG) { if (bar === 0) { desk(t, D); at(960, 540, 1.02, 0, () => { c.translate(-960, -540); pane(40, 30, 1840, 940, 'chart.exe', (x, y, w, h) => { box(x, y, w, h, 0, '#fff'); }, D); }); sparks(t, s + BIG, D.accent, 70); punchline(t, s, claim(M), hype ? '#0b7a53' : '#d3142f', INK); } else { crash(t, D); if (bar === 1) { at(960, 540, 1.05, 0, () => { c.translate(-960, -540); c.globalAlpha = 0.25; picture(M, 1, D); }); } sparks(t, s + BIG, '#fff', 70); punchline(t, s, claim(M), '#fff', bar === 1 ? '#ffd23f' : '#fff'); } return; }
      if (bar === 0) { desk(t, D); const two = setup(M); if (i < 2) for (let j = 0; j <= i; j++) { const k = back(p(t, s + ON[j], 0.18)); at(j ? 1130 : 800, j ? 640 : 380, 1.45 * mix(0.6, 1, k), 0, () => alertBox(-410, -165, 'wallet.exe', two[j][0], two[j][1], D, j === i)); } else { const k = out(p(q, ON[2], 0.2)); at(960, 500, mix(0.4, 1, k), 0, () => pane(-920, -470, 1840, 940, 'chart.exe', (x, y, w, h) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y - 90); c.scale(w / W, w / W); c.fillStyle = INK; c.fillRect(0, 0, W, 1200); picture(M, p(q, ON[2], 0.74), D); c.restore(); }, D)); } }
      else if (bar === 1) { // the frozen window leaves copies of itself everywhere
        desk(t, D); const n = Math.floor(q * 34) + 1; for (let j = 0; j < n; j++) { const u = j / 34, x = 150 + Math.abs(((u * 1050) % 1900) - 950), y = 20 + Math.abs(((u * 1500 + 200) % 1240) - 620), [h, l] = D.hits[Math.min(4, beat(u))]; alertBox(x, y, hype ? 'winning.exe' : 'help.exe', h, l, D, j === n - 1); } }
      else { // the task manager
        desk(t, D); pane(130, 40, 1660, 920, 'Task Manager', (x, y, w) => { box(x + 24, y + 24, w - 48, 78, 0, '#e9e9e9'); say(D.round ? 'What is still using this wallet' : 'What is using this wallet', x + 50, y + 64, 40, '#444', jak); D.hits.forEach(([a, b], j) => { if (i < j) return; const v = y + 130 + j * 138, hot = i === j; box(x + 24, v, w - 48, 128, 0, hot ? (hype ? '#0b6b4b' : '#8f1230') : '#fff'); say(b, x + 56, v + 66, fit(b, 760, 58), hot ? '#fff' : '#333'); say(a, x + w - 60, v + 66, fit(a, 640, 92), hot ? '#fff' : INK, { align: 'right' }); }); }, D); }
    },
  };

  /* ── 7. the quiz ── */
  function stage(t: number, D: LapScript) { const { c } = K; sky([[0, '#0c0524'], [0.7, '#2a0f5c'], [1, '#12062e']]); glow(960, 420, 900, good(D) ? 'rgba(52,211,153,.2)' : 'rgba(255,59,92,.22)'); for (let i = 0; i < 6; i++) { const x = 160 + i * 320, a = Math.sin(t * 0.9 + i * 1.3) * 420; shape([[x - 16, -60], [x + 16, -60], [x + a + 170, H], [x + a - 170, H]], `rgba(${i % 2 ? '150,110,255' : '90,190,255'},.1)`); } for (let i = 0; i < 22; i++) disc(45 + i * 87, 24, 13, (i + Math.floor(t * 6)) % 3 ? '#4b2a96' : '#ffd23f'); c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(960, 1120, 1300, 200, 0, 0, TAU); c.fill(); }
  function hex(x: number, y: number, w: number, h: number, s: string, o: { bg?: string; ink?: string; tag?: string; max?: number } = {}) { const z = h / 2, at0 = (g: number, col: string) => shape([[x - g, y + z], [x + z - g * 0.4, y - g], [x + w - z + g * 0.4, y - g], [x + w + g, y + z], [x + w - z + g * 0.4, y + h + g], [x + z - g * 0.4, y + h + g]], col); at0(8, '#8d7bff'); at0(0, o.bg ?? '#120a34'); const ink = o.ink ?? '#fff', pad = o.tag ? 110 : 0; if (o.tag) say(o.tag, x + z + 24, y + z, h * 0.42, o.bg ? ink : '#ffd23f'); say(s, o.tag ? x + z + pad : x + w / 2, y + z, fit(s, w - h - pad - 20, o.max ?? h * 0.5), ink, o.tag ? {} : mid); }
  function round(t: number, [n, label]: [string, string], step: number, D: LapScript) { // step: 0 the question, 1 the answers, 2 locked in, 3 the truth
    const wrong = good(D) ? ['NOT ENOUGH', 'NOBODY COUNTED', 'ASK MAMA'] : ['TOO MANY', 'WE LOST COUNT', 'ASK MAMA'], all = [wrong[0], wrong[1], n, wrong[2]]; hex(120, 400, 1680, 220, step === 3 ? `${n} ${label}` : `FILL THE GAP:  ______ ${label}`, { max: 84 });
    if (step > 0) all.forEach((s, j) => { const x = 120 + (j % 2) * 860, y = 680 + Math.floor(j / 2) * 170, me = j === 2; hex(x, y, 820, 130, s, { tag: 'ABCD'[j], bg: me && step === 2 ? '#ff9d1c' : me && step === 3 ? '#34d399' : undefined, ink: me && step > 1 ? INK : step === 3 ? '#6f62ad' : '#fff' }); });
  }
  const host = (t: number, x: number, y: number, z: number, D: LapScript, talk: boolean) => person(x, y, z, WHO.host, good(D) ? 1 : -1, talk ? t : 0);
  const quiz: Scene = {
    back: stage, check: () => ['SHOW', 'YOUR', 'RECEIPTS.'],
    opening(t, D) {
      const { i, s, k } = cut(t), hype = good(D); if (i > 8) return fill('#040506'); stage(t, D);
      if (i < 0) { slam('WHO WANTS', t, 0.5, 960, 300, 170, '#fff', { ...mid, from: 1.15 }); slam('TO BE A', t, 1.1, 960, 490, 130, '#b9a8ff', { ...mid, from: 1.15 }); slam(hype ? 'WINNER?' : 'WARNING?', t, 1.75, 960, 730, 300, '#ffd23f', { ...mid, from: 1.4 }); }
      else if (i === 0) { host(t, 470, 420, 1.6, D, k < 2.6); say('OUR NEXT CONTESTANT:', 860, 330, 70, '#b9a8ff'); slam(D.name, t, s + 0.6, 860, 470, fit(D.name, 960, 170), '#fff', { from: 1.2 }); say(hype ? 'HAS NEVER BEEN TO BED' : 'WAS TOLD NOT TO COME', 860, 640, 62, D.accent); }
      else if (i <= 4) { person(560, 210, 0.9, WHO.host, 1, i === 1 ? t : 0); critter(1350, 250, 0.8, t, 0, D); round(t, D.hits[0], i - 1, D); if (i === 4) sparks(t, s, '#ffd23f', 50); if (i === 3) { slam('LOCKED IN', t, s, 950, 230, 84, '#ff9d1c', mid); } }
      else if (i === 5) { slam('PHONE A FRIEND', t, s, 960, 540, 175, '#fff', { ...mid, from: 1.2 }); }
      else if (i === 6 || i === 7) { person(520, 450, 1.8, WHO.mama, hype ? 1 : -1, i === 7 ? t : 0); if (i === 6) for (let j = 0; j < 3; j++) { const u = (k * 1.4 + j / 3) % 1; K.c.strokeStyle = `rgba(255,143,171,${1 - u})`; K.c.lineWidth = 14; K.c.beginPath(); K.c.arc(520, 450, 260 + u * 420, 0, TAU); K.c.stroke(); } const L = i === 6 ? ['MAMA', 'IS RINGING'] : hype ? ['“OF COURSE', 'IT WON.”'] : ['“PLEASE', 'COME HOME.”']; L.forEach((l, j) => say(l, 960, 430 + j * 170, fit(l, 860, 160), j && i === 6 ? '#ff8fab' : '#fff')); }
      else { veil(0.35); slam('FINAL ANSWER?', t, s, 960, 520, 195, '#ffd23f', { ...mid, from: 1.12 }); }
    },
    main(t, bar, s, D) {
      const M = D.moments[bar], q = t - s, i = beat(q), hype = good(D), { c } = K;
      if (q >= BIG) { if (bar === 1) { stage(t, D); at(960, 540, 1.1, -0.03, () => { c.translate(-960, -540); picture(M, 1, D); }); veil(0.62); punchline(t, s, claim(M), D.accent, '#fff'); } else if (bar === 0) { beams(t, D.accent, true); punchline(t, s, claim(M), INK, INK); } else { stage(t, D); punchline(t, s, claim(M), '#ffd23f', '#fff'); } K.burst(t, s + BIG, 90, (j) => { K.c.fillStyle = ['#ffd23f', '#fff', '#8d7bff', D.accent][j % 4]; K.c.fillRect(-14, -22, 28, 44); }); return; }
      if (bar === 0) { stage(t, D); if (i >= 2) { at(960, 540, mix(1.35, 1, out(p(q, ON[2], 0.3))), 0, () => { c.translate(-960, -540); picture(M, p(q, ON[2], 0.74), D); }); return; } const [n, l] = setup(M)[i]; hex(120, 210, 1680, 430, n, { max: 300, bg: i ? D.accent : '#ff9d1c', ink: INK }); if (l) hex(360, 720, 1200, 170, l, { max: 84 }); }
      else if (bar === 1) { // the ladder, in whichever direction it goes
        stage(t, D); critter(400, 560, 1.35, t, 1, D); const on = hype ? 4 - i : i; D.hits.forEach(([n, l], j) => { const row = hype ? 4 - j : j, y = 50 + row * 200, here = row === on; if (i < j) { hex(800, y, 1040, 160, '', {}); return; } hex(here ? 760 : 800, y, here ? 1080 : 1040, 160, `${n}  ${l}`, { bg: here ? (hype ? '#34d399' : '#ff3b5c') : undefined, ink: here ? INK : '#b9a8ff', max: 74 }); }); say(hype ? 'GOING UP' : 'GOING DOWN', 400, 950, 92, '#fff', mid); }
      else { // the audience has opinions
        stage(t, D); const ask = D.round ? 'ONE MORE TRADE?' : 'SHOULD IT STOP?', bars: [string, number][] = D.round ? (hype ? [['YES', 0.8], ['OBVIOUSLY', 0.95], ['TWO MORE', 0.6], ['MAMA: BED', 0.2]] : [['NO', 0.7], ['PLEASE NO', 0.95], ['NOT AGAIN', 0.8], ['YES', 0.12]]) : hype ? [['NO', 0.72], ['NEVER', 0.95], ['WHY', 0.5], ['MAMA: YES', 0.24]] : [['YES', 0.8], ['PLEASE', 0.95], ['NOW', 0.7], ['ONE MORE', 0.16]]; slam(ask, t, s, 960, 150, 180, '#fff', { ...mid, from: 1.2 }); bars.forEach(([l, v], j) => { const k = i > j ? out(p(t, s + ON[j + 1], 0.25)) : 0, x = 170 + j * 410, h = 600 * v * k; box(x, 910 - h, 340, h, 18, j === 1 ? '#ffd23f' : '#8d7bff'); say(l, x + 170, 985, fit(l, 350, 78), '#fff', mid); }); }
    },
  };

  return { news, arcade, wild, court, launch, desktop, quiz };
}
