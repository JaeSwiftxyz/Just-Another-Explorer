import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LapFacts } from './api';
import { FILMS } from './films';
import { createFilm } from './lapFilm';
import { lapScript, LOOKS, POSTER } from './lapScript';
import { aacPackets, mp4 } from './mp4';

const quiet: LapFacts = {
  ok: true, done: true, name: '', tx_count: 40, complete: true, failed: 0, fees_sol: '0.0002', first_day: 20000, last_day: 20009, active: 4, streak: 2, gap: 2, busiest: { day: 20003, count: 12 },
  days_from: 20000, days: [9, 9, 0, 12, 0, 0, 0, 0, 0, 10], swaps: 0, coins: 0, perps: null, perps_read: true, best: null, worst: null, more_best: [], more_worst: [], early: null, made: 20010 * 86400,
};
const busy: LapFacts = {
  ...quiet, name: 'me.sns', tx_count: 14418, failed: 2112, best: { cost: 74.29, got: 550.77, from: 20003 * 86400, t: 20003 * 86400 + 64, line: [[0, 1], [1, 7]] }, worst: { cost: 240.08, got: 23.85, from: 20001 * 86400, t: 20001 * 86400 + 369, line: null },
  early: { mint: 'm', symbol: 'VVV', sold: 22.64, now: 32.32, missed: 331, t: 20002 * 86400, line: null },
  perps: { closes: 881, wins: 454, volume: 6100614.85, fees: 4608.59, win_run: Array(17).fill(3), loss_run: Array(18).fill(-9), loss_day: true, best_day: { day: 20001, usd: 504.98, pnls: [500, 4.98] }, worst_day: { day: 20000, usd: -669.84, pnls: [-669.84] }, liquidations: Array(52).fill(['SOL', 'long', 12.5]) },
};
const trade = (cost: number, got: number, day: number) => ({ cost, got, from: day * 86400, t: day * 86400 + 90, line: null });
const long: LapFacts = { ...busy, coins: 12, swaps: 80, more_best: [trade(100, 300, 20001), trade(50, 90, 20002)], more_worst: [trade(300, 100, 20001), trade(90, 20, 20002)] };
const words = (o: unknown) => JSON.stringify(o);

describe('wallet films', () => {
  it('tells the two stories from one busy wallet', () => {
    const hype = lapScript(busy, 'hype', 'me.sns', 'wallet', 'phone')!;
    expect(hype.moments.slice(0, 3).map((m) => m.kind)).toEqual(['flip', 'streak', 'tally']);
    expect(hype.moments[0]).toMatchObject({ a: '$74', b: '$551', big: '×7.4', small: 'IN 64 SECONDS.', as: 'BOUGHT 00:00:00' });
    expect(hype.moments[1]).toMatchObject({ count: 17, word: 'WINS' });
    expect(hype.moments[2]).toMatchObject({ n: '+$505', word: 'IN ONE DAY', steps: [500, 4.98] });
    expect(hype.hits.slice(0, 3)).toEqual([['$6.1M', 'TRADED ON PERPS'], ['454', 'WINNING CLOSES'], ['12', 'IN ONE DAY']]);
    expect(hype.cards.slice(2, 5)).toEqual(['TURNED $74 INTO $551', '17 WINS IN A ROW', '14,418 TRANSACTIONS']);
    expect(hype.notes[0]).toEqual(['Mama ❤️', 'Are you still awake?']);
    const roast = lapScript(busy, 'roast', 'me.sns', 'wallet', 'phone')!;
    expect(roast.moments.slice(0, 3).map((m) => m.kind)).toEqual(['stack', 'flip', 'flip']);
    expect(roast.moments[0]).toMatchObject({ big: '52 TIMES.', count: 52 });
    expect(roast.moments[0].kind === 'stack' && roast.moments[0].items.length).toBe(40);
    expect(roast.moments[1]).toMatchObject({ big: '−90%', small: 'IN 6 MINUTES.' });
    // 331 missed on a coin that went from 22.64 to 32.32 means it was sold for 774
    expect(roast.moments[2]).toMatchObject({ as: 'SOLD VVV FOR', a: '$774', bs: 'WORTH NOW', b: '$1,105', big: '+43%', small: 'VVV, WITHOUT YOU.' });
    expect(roast.notes).toContainEqual(['Wallet', 'SOL long liquidated. −$12.50']);
    expect(words(lapScript({ ...busy, early: { ...busy.early!, sold: 0 } }, 'roast', 'x', 'wallet', 'phone'))).not.toMatch(/WITHOUT YOU|Infinity|∞/);
  });
  it('gives a wallet with enough stories a minute, starting with the same three', () => {
    for (const mode of ['hype', 'roast'] as const) {
      const [minute, short] = [long, { ...long, more_best: [], more_worst: [], perps: null, early: null }].map((d) => lapScript(d, mode, 'me.sns', 'wallet', 'phone')!);
      expect([minute.seconds, short.seconds]).toEqual([60, 35]);
      expect([minute.moments.length, minute.hits.length, short.moments.length, short.hits.length]).toEqual([6, 10, 3, 5]);
      expect(new Set(minute.moments.map(words)).size).toBe(6);
      expect(new Set(minute.hits.map(words)).size).toBe(10);
      expect(minute.moments.slice(0, 3)).toEqual(lapScript(busy, mode, 'me.sns', 'wallet', 'phone')!.moments.slice(0, 3));
      expect(minute.moments.filter((m) => m.kind === 'flip').length).toBeGreaterThanOrEqual(3);
    }
  });
  it('backs every moment up with something true', () => {
    const proof = (d: LapFacts, mode: 'hype' | 'roast') => lapScript(d, mode, 'x', 'wallet', 'phone')!.moments.map((m) => m.proof);
    expect(proof(long, 'hype').slice(0, 3)).toEqual([['$74 INTO $551', '$476 MORE THAN IT COST.'], ['+$51 FROM ALL 17', 'EVERY PILLAR IS ONE WIN.'], ['2 TRADES CLOSED', 'EVERY STEP IS ONE TRADE.']]);
    expect(proof(long, 'roast').slice(0, 3)).toEqual([['−$650 IN TOTAL', 'THE NEWEST 40 OF 52.'], ['$240 INTO $24', '$216 LESS THAN IT COST.'], ['$774 THEN. $1,105 NOW.', '$331 LEFT ON THE TABLE.']]);
    // 20000 is 4 October 2024, a Friday: two busy days, a day off, one more, then five days of nothing
    const [tx, streak, active] = lapScript(quiet, 'hype', 'x', 'wallet', 'phone')!.moments;
    expect(tx).toMatchObject({ proof: ['SINCE 4 OCT 2024', 'EVERY SQUARE IS ONE DAY.'] });
    expect(streak).toMatchObject({ mark: [0, 2], proof: ['4 OCT TO 5 OCT 2024', 'NOT ONE DAY MISSED.'] });
    expect(active).toMatchObject({ week: [10, 12, 0, 0, 0, 9, 9], proof: ['BUSIEST ON MONDAYS', '10 DAYS, BY WEEKDAY.'] });
    expect(lapScript({ ...quiet, streak: 90 }, 'hype', 'x', 'wallet', 'phone')!.moments[1]).toMatchObject({ mark: undefined });
  });
  it('fills both films for a quiet wallet without inventing trades', () => {
    for (const mode of ['hype', 'roast'] as const) {
      for (const facts of [quiet, { ...quiet, complete: false }, { ...quiet, failed: 40, fees_sol: '0', active: 2, streak: 1, gap: 0, busiest: { day: 20003, count: 5 } }]) {
        const s = lapScript(facts, mode, 'abc', 'wallet', 'phone')!;
        expect(s.moments).toHaveLength(3);
        expect(new Set(s.moments.map(words)).size).toBe(3);
        expect(s.moments.every((m) => m.kind === 'tally')).toBe(true);
        expect(s.hits).toHaveLength(5);
        expect(new Set(s.hits.map(words)).size).toBe(5);
        expect(s.receipt.rows.length).toBeGreaterThanOrEqual(5);
        expect(words(s)).not.toMatch(/WINS|LIQUIDAT|PERP|undefined|NaN|\$|Bought|Sold/i);
      }
    }
  });
  it('sends as many messages, and shows as many cards, as the sound files have pings for', () => {
    for (const mode of ['hype', 'roast'] as const) {
      for (const facts of [quiet, busy, { ...busy, perps: null }, { ...busy, best: null, worst: null, early: null }]) {
        const s = lapScript(facts, mode, 'abc', 'wallet', 'phone')!;
        expect(s.notes).toHaveLength(15);
        expect(s.cards).toHaveLength(8);
      }
    }
  });
  it('lands the reel on any word, and always the same one for the same wallet', () => {
    for (const mode of ['hype', 'roast'] as const) {
      const lands = (id: string) => lapScript(busy, mode, 'x', id, 'days')!.reel;
      const seen = new Set(Array.from({ length: 400 }, (_, i) => lands(`wallet${i}`).at(-1)));
      expect(seen.size).toBe(16);
      expect(new Set(lands('a')).size).toBe(16);
      expect(lands('a')).toEqual(lands('a'));
      if (mode === 'roast') expect(seen).toContain('JEET');
    }
  });
  it('never claims an overall profit, and leaves a wallet with almost no history alone', () => {
    expect(words(lapScript(busy, 'hype', 'x', 'wallet', 'trailer'))).not.toMatch(/TOTAL PROFIT|IN PROFIT|LOSS|LIQUIDATED|\bUP\b/);
    expect(lapScript({ ...quiet, tx_count: 9 }, 'hype', 'x', 'wallet', 'trailer')).toBeNull();
  });
  it('only calls the first square the start when it is', () => {
    const days = (d: LapFacts) => lapScript(d, 'hype', 'x', 'wallet', 'days')!;
    expect(days(quiet)).toMatchObject({ first: true, before: 0 });
    expect(days({ ...quiet, complete: false })).toMatchObject({ first: false, more: '+' });
    expect(days({ ...quiet, tx_count: 100, first_day: 19000 })).toMatchObject({ first: false, before: 60 });
  });
  it('says when a history was too long to read in full', () => {
    expect(words(lapScript({ ...quiet, tx_count: 20000, complete: false }, 'hype', 'x', 'wallet', 'trailer'))).toMatch(/20,000\+.*"DAYS ACTIVE","4\+"/);
  });
});

describe('every named film', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is one style and one side, and none is missing', () => {
    expect(FILMS.map((f) => `${f.look} ${f.mode}`).sort()).toEqual(LOOKS.flatMap((l) => [`${l} hype`, `${l} roast`]).sort());
    expect(new Set(FILMS.map((f) => f.name)).size).toBe(FILMS.length);
  });
  it('draws from start to end, for a long film, a short one and a quiet wallet', () => {
    const said = new Set<string>();
    const make = () => {
      const canvas = { width: 1920, height: 1080, getContext: () => ctx };
      const own: Record<string, unknown> = {
        canvas, measureText: (s: string) => ({ width: s.length * 60 }), createLinearGradient: () => ({ addColorStop: () => {} }), createRadialGradient: () => ({ addColorStop: () => {} }),
        getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), fillText: (s: string) => said.add(s),
      };
      const ctx: unknown = new Proxy(own, { get: (o, k: string) => (k in o ? o[k] : () => {}), set: (o, k: string, v) => ((o[k] = v), true) });
      return canvas;
    };
    vi.stubGlobal('document', { createElement: make });
    for (const { look, mode } of FILMS) {
      for (const facts of [long, busy, quiet, { ...busy, perps: null, worst: null, early: null, complete: false }]) {
        const script = lapScript(facts, mode, 'abc', 'wallet', look)!;
        const film = createFilm();
        for (let t = 0; t < script.seconds; t += 0.25) film(make().getContext() as CanvasRenderingContext2D, script, t, 1);
      }
      expect(POSTER[look]).toBeLessThan(20);
    }
    expect([...said]).toEqual(expect.arrayContaining(['$74 INTO $551', '$476 MORE THAN IT COST.', 'PROVE']));
    expect([...said].filter((s) => /undefined|NaN|Infinity|\[object/.test(s))).toEqual([]);
  });
});

describe('mp4', () => {
  // two AAC packets of 3 and 2 bytes, 48 kHz stereo
  const adts = (body: number[]) => [0xff, 0xf1, 0x4c, 0x80, (body.length + 7) >> 3, (((body.length + 7) & 7) << 5) | 31, 0xfc, ...body];
  const sound = aacPackets(Uint8Array.from([...adts([1, 2, 3]), ...adts([4, 5])]));
  it('splits an AAC file into packets', () => {
    expect([sound.rate, sound.channels, [...sound.config]]).toEqual([48000, 2, [0x11, 0x90]]);
    expect(sound.packets.map((q) => [...q])).toEqual([[1, 2, 3], [4, 5]]);
  });
  it('points each chunk at its own bytes', () => {
    const frames = [0, 1, 2].map((i) => ({ data: Uint8Array.from([100 + i, 0]), time: Math.round((i * 1e6) / 2), key: i === 0 }));
    const file = mp4({ width: 16, height: 16, fps: 2, avcC: Uint8Array.from([1]), frames, sound });
    const view = new DataView(file.buffer);
    const at = (name: string) => [...file.keys()].filter((i) => String.fromCharCode(...file.slice(i, i + 4)) === name);
    const starts = at('stco').map((i) => view.getUint32(i + 12));
    expect(file[starts[0]]).toBe(100);
    expect([...file.slice(starts[1], starts[1] + 3)]).toEqual([1, 2, 3]);
    expect(view.getUint32(0) + view.getUint32(view.getUint32(0)) + 4).toBe(at('mdat')[0]);
  });
});
