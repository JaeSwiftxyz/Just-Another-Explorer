import type { LapFacts, LapFlip } from './api';

/** Turns a wallet's facts into the script of one film: 35 seconds, or 60 when there are enough stories to fill it. Every line has to be true of the facts it is given. */

export type LapMode = 'hype' | 'roast';
/** The ways to tell it, in the order the page offers them. */
export const LOOKS = ['phone', 'trailer', 'days', 'news', 'arcade', 'wild', 'court', 'launch', 'desktop', 'quiz'] as const;
// a still from each opening
export const POSTER = { phone: 14.4, trailer: 10, days: 17, news: 14.6, arcade: 13, wild: 10.2, court: 10.2, launch: 7.8, desktop: 14, quiz: 13 };
export type LapLook = (typeof LOOKS)[number];
/** One song, three mixes: message pings, ticks that speed up, or nothing added before the drop. */
export const soundOf = (look: LapLook) => (look === 'phone' ? 'phone' : look === 'days' || look === 'arcade' || look === 'desktop' ? 'days' : 'trailer');
type Line = [number, number][];
/** `proof` is what the 60 second film says under the picture that backs a moment up. */
export type Moment = { proof: [string, string] } & (
  | { kind: 'flip'; a: string; as: string; b: string; bs: string; cost: number; got: number; line: Line | null; secs: number; big: string; small: string }
  | { kind: 'streak'; vals: number[]; count: number; word: string; letter: string; big: string }
  | { kind: 'stack'; word: string; items: [string, string, string][]; count: number; big: string; small: string }
  /** What to back it up with: each trade of a day, a stretch of days, transactions by weekday from Sunday, or the part of all transactions that is lit. */
  | { kind: 'tally'; n: string; word: string; small: string; steps?: number[]; mark?: [number, number]; week?: number[]; share?: number }
);
export interface LapScript {
  seconds: 35 | 60;
  /** The long film tells six moments in two rounds of three, and the jokes change for the second. */
  round?: number;
  mode: LapMode;
  accent: string;
  name: string;
  date: string;
  days: number[];
  /** The day the first of those squares stands for. */
  from: number;
  /** Transactions older than those squares, and whether the first square really is the wallet's first day. */
  before: number;
  first: boolean;
  more: string;
  look: LapLook;
  /** The openings: title cards for the trailer, messages for the phone. */
  cards: string[];
  notes: [string, string][];
  /** The best stories, then shorter facts: three and five, or twice that in the long film. */
  moments: Moment[];
  hits: [string, string][];
  receipt: { title: string; rows: [string, string][]; total: string; stamp: string };
  reel: string[];
}

const DAY = 86400;
export const count = (n: number) => Math.round(n).toLocaleString('en-US');
export const money = (n: number) => {
  const v = Math.abs(n);
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e5) return `$${Math.round(v / 1e3)}K`;
  if (v >= 20) return `$${count(v)}`;
  return `$${v.toFixed(2)}`;
};
const plural = (n: number, word: string, more = '') => `${count(n)}${more} ${word}${n === 1 && !more ? '' : 'S'}`;
const dayName = (day: number, year = true) => new Date(day * DAY * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' }).toUpperCase().replace('SEPT', 'SEP');
const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 19);

/** What gets stamped on the receipt: the good film, then the bad one. */
const STAMPS: Partial<Record<LapLook, [string, string]>> = {
  news: ['FRONT PAGE', 'BAD NEWS'], arcade: ['HIGH SCORE', 'GAME OVER'], wild: ['APEX', 'EATEN'], court: ['NOT GUILTY', 'GUILTY'], launch: ['LANDED', 'CRASHED'], desktop: ['INSTALLED', 'CRASHED'], quiz: ['CORRECT', 'WRONG'],
};
const HYPE = ['WINNER', 'CHAD', 'WHALE', 'GENIUS', 'SNIPER', 'MENACE', 'APE', 'BOSS', 'WIZARD', 'SAVAGE', 'GOAT', 'KILLER', 'ICON', 'MONSTER', 'DIAMONDHAND', 'LEGEND'];
const ROAST = ['FOOL', 'BAGHOLDER', 'CLOWN', 'DEGEN', 'TOURIST', 'MUPPET', 'DONUT', 'GAMBLER', 'PLONKER', 'DIP BUYER', 'MELT', 'NOOB', 'MUG', 'EXIT LIQUIDITY', 'JEET', 'PAPERHAND'];

export function lasted(secs: number): string {
  if (secs < 1) return 'IN ONE SECOND.';
  const [n, unit] = secs < 120 ? [secs, 'SECOND'] : secs < 7200 ? [secs / 60, 'MINUTE'] : secs < 2 * DAY ? [secs / 3600, 'HOUR'] : [secs / DAY, 'DAY'];
  return `IN ${plural(Math.floor(n), unit)}.`;
}

function flip(f: LapFlip): Moment {
  const times = f.got / f.cost;
  const short = f.t - f.from < DAY;
  const when = (t: number) => (short ? clock(t) : dayName(Math.floor(t / DAY)));
  const change = Math.round((times - 1) * 100);
  return {
    kind: 'flip', a: money(f.cost), as: `BOUGHT ${when(f.from)}`, b: money(f.got), bs: `SOLD ${when(f.t)}`, cost: f.cost, got: f.got, line: f.line, secs: f.t - f.from,
    proof: [`${money(f.cost)} INTO ${money(f.got)}`, `${money(f.got - f.cost)} ${change < 0 ? 'LESS' : 'MORE'} THAN IT COST.`],
    big: times >= 2 ? `×${times >= 100 ? count(times) : times.toFixed(1)}` : `${change < 0 ? '−' : '+'}${Math.abs(change)}%`, small: lasted(f.t - f.from),
  };
}

/** What a coin sold for, against what the same coins are worth now. */
function soldEarly(e: NonNullable<LapFacts['early']>, days: number): Moment {
  const cost = (e.sold * e.missed) / (e.now - e.sold);
  const got = cost + e.missed;
  return {
    kind: 'flip', a: money(cost), as: `SOLD ${e.symbol.toUpperCase().slice(0, 12)} FOR`, b: money(got), bs: 'WORTH NOW', cost, got, line: e.line, secs: days * DAY, proof: [`${money(cost)} THEN. ${money(got)} NOW.`, `${money(e.missed)} LEFT ON THE TABLE.`],
    big: got / cost >= 2 ? `×${got / cost >= 100 ? count(got / cost) : (got / cost).toFixed(1)}` : `+${Math.round((got / cost - 1) * 100)}%`, small: `${e.symbol.toUpperCase().slice(0, 12)}, WITHOUT YOU.`,
  };
}

/** Null when there is not enough history to fill a film without padding it. */
export function lapScript(d: LapFacts, mode: LapMode, label: string, id: string, look: LapLook): LapScript | null {
  if (d.tx_count < 10 || d.active < 2) return null;
  const p = d.perps;
  const more = d.complete ? '' : '+';
  const atLeast = (n: number) => `${count(n)}${more}`;
  const txs = atLeast(d.tx_count);
  const since = String(new Date(d.first_day * DAY * 1000).getUTCFullYear());
  const worked = Math.floor((1 - d.failed / d.tx_count) * 100);
  const idle = d.last_day - d.first_day + 1 - d.active;
  const hype = mode === 'hype';
  const liquidations = p?.liquidations ?? [];
  // 30 pillars fit on screen; the number above them is always the real one
  const total = (vals: number[]) => vals.reduce((n, v) => n + v, 0);
  const run = (vals: number[], word: string, letter: string): Moment => ({ proof: [`${letter === 'W' ? '+' : '−'}${money(total(vals))} FROM ALL ${vals.length}`, vals.length > 30 ? 'THE LAST 30 OF THEM.' : `EVERY PILLAR IS ONE ${letter === 'W' ? 'WIN' : 'LOSS'}.`], kind: 'streak', vals: vals.slice(-30).map(Math.abs), count: vals.length, word, letter, big: 'IN A ROW.' });

  const symbol = d.early?.symbol.toUpperCase().slice(0, 12);
  const square = d.days_from === d.first_day ? 'EVERY SQUARE IS ONE DAY.' : `THE LAST ${plural(d.days.length, 'DAY')}, SQUARE BY SQUARE.`;
  // the longest stretch of squares that pass, or nothing when it is not the one the number is about
  const stretch = (pass: (n: number) => boolean, length: number): [number, number] | undefined => {
    let len = 0;
    const end = d.days.findIndex((n) => (len = pass(n) ? len + 1 : 0) === length);
    return length > 0 && end >= 0 ? [end - length + 1, length] : undefined;
  };
  const between = ([from, len]: [number, number]) => {
    const [a, b] = [d.days_from + from, d.days_from + from + len - 1];
    const year = (day: number) => new Date(day * DAY * 1000).getUTCFullYear();
    return len === 1 ? dayName(a) : `${dayName(a, year(a) !== year(b))} TO ${dayName(b)}`;
  };
  const hot = d.busiest.day - d.days_from;
  const biggest: Moment = {
    kind: 'tally', n: atLeast(d.busiest.count), word: 'IN ONE DAY', small: `${dayName(d.busiest.day)}.`,
    mark: hot >= 0 ? [hot, 1] : undefined, proof: [`${count(d.tx_count / d.active)} ON AN AVERAGE ACTIVE DAY`, square],
  };
  const row = stretch((n) => n > 0, d.streak);
  const straight = (small: string): Moment => ({ kind: 'tally', n: plural(d.streak, 'DAY', more), word: 'LONGEST STREAK', small, mark: row, proof: [row ? between(row) : `${plural(d.active, 'ACTIVE DAY', more)}`, row ? 'NOT ONE DAY MISSED.' : square] });
  const away = stretch((n) => n === 0, d.gap);
  // 1 January 1970 was a Thursday
  const weekday = (i: number) => (d.days_from + i + 4) % 7;
  const week = Array.from({ length: 7 }, (_, w) => total(d.days.filter((_, i) => weekday(i) === w)));
  const everyTx = (small: string): Moment => ({ kind: 'tally', n: txs, word: 'TRANSACTIONS', small, proof: [d.complete ? `SINCE ${dayName(d.first_day)}` : `THE NEWEST ${count(d.tx_count)}`, square] });
  const present = (small: string): Moment => ({
    kind: 'tally', n: atLeast(d.active), word: 'DAYS ACTIVE', small, week,
    proof: [`BUSIEST ON ${['SUN', 'MON', 'TUES', 'WEDNES', 'THURS', 'FRI', 'SATUR'][week.indexOf(Math.max(...week))]}DAYS`, `${plural(d.days.length, 'DAY')}, BY WEEKDAY.`],
  });
  const perpsDay = (day: { day: number; usd: number; pnls: number[] }, sign: string): Moment => ({
    kind: 'tally', n: `${sign}${money(day.usd)}`, word: 'IN ONE DAY', small: `${dayName(day.day)}.`, steps: day.pnls, proof: [`${plural(day.pnls.length, 'TRADE')} CLOSED`, 'EVERY STEP IS ONE TRADE.'],
  });

  type Key = 'flip' | 'run' | 'liq' | 'early' | 'day' | 'tx' | 'active' | 'failed' | 'busiest' | 'streak' | 'gap' | 'worked' | 'none';
  // best first; the plain totals at the end are there for every wallet, so there are always three
  const moments: ([Key, Moment] | false)[] = hype
    ? [
        !!d.best && (d.best.got / d.best.cost >= 1.2 || d.best.got - d.best.cost >= 50) && ['flip', flip(d.best)],
        !!p && p.win_run.length >= 5 && ['run', run(p.win_run, 'WINS', 'W')],
        !!p?.best_day && p.best_day.usd >= 20 && ['day', perpsDay(p.best_day, '+')],
        ['tx', everyTx('AND COUNTING.')],
        ['streak', straight(d.streak >= 5 ? 'NO DAYS OFF.' : 'LOCKED IN.')],
        ['active', present('STILL HERE.')],
        ['busiest', biggest],
        ['worked', { kind: 'tally', n: atLeast(d.tx_count - d.failed), word: 'WENT THROUGH', small: 'ON CHAIN. FOREVER.', share: 1 - d.failed / d.tx_count, proof: [d.failed ? `ONLY ${atLeast(d.failed)} DID NOT` : 'NOT ONE FAILED', 'THE BRIGHT ONES WENT THROUGH.'] }],
      ]
    : [
        liquidations.length > 0 && ['liq', {
          kind: 'stack', word: 'LIQUIDATED', items: liquidations.slice(-40).map(([coin, side, usd]) => [coin, side.toUpperCase(), `−$${usd.toFixed(2)}`]), count: liquidations.length,
          proof: [`−${money(total(liquidations.map(([, , usd]) => usd)))} IN TOTAL`, liquidations.length > 40 ? `THE NEWEST 40 OF ${count(liquidations.length)}.` : 'EVERY CARD IS ONE LIQUIDATION.'],
          big: liquidations.length === 1 ? 'ONCE.' : liquidations.length === 2 ? 'TWICE.' : `${count(liquidations.length)} TIMES.`, small: liquidations.length === 1 ? 'ONCE IS ENOUGH.' : 'AND KEPT GOING.',
        }],
        !!d.worst && d.worst.got / d.worst.cost <= 0.85 && ['flip', flip(d.worst)],
        !!d.early && d.early.sold > 0 && ['early', soldEarly(d.early, d.made / DAY - d.early.t / DAY)],
        !!p && p.loss_run.length >= 5 && ['run', run(p.loss_run, 'LOSSES', 'L')],
        !!p?.worst_day && p.worst_day.usd <= -10 && ['day', perpsDay(p.worst_day, '−')],
        d.failed >= 20 && ['failed', { kind: 'tally', n: atLeast(d.failed), word: 'FAILED', small: 'SKILL ISSUE.', share: d.failed / d.tx_count, proof: [`${Math.max(1, Math.round((d.failed / d.tx_count) * 100))}% OF ALL OF THEM`, 'THE BRIGHT ONES FAILED.'] }],
        d.busiest.count >= 20 && ['busiest', { ...biggest, small: 'TOUCH GRASS.' }],
        d.gap >= 7 && ['gap', { kind: 'tally', n: plural(d.gap, 'DAY', more), word: 'GONE', small: 'THEN CAME BACK.', mark: away, proof: [away ? between(away) : 'NOTHING AT ALL', away ? 'NOT ONE TRANSACTION.' : square] }],
        ['tx', everyTx('FOR WHAT?')],
        ['active', present('GO OUTSIDE.')],
        d.busiest.count < 20 && ['busiest', { ...biggest, small: 'THAT WAS THE BIG ONE.' }],
        ['streak', straight(d.streak >= 5 ? 'SEEK HELP.' : 'IS THAT IT?')],
        ['none', { kind: 'tally', n: '0', word: 'LESSONS LEARNED', small: 'AS USUAL.', proof: ['WE CHECKED TWICE', square] }],
      ];
  const all = moments.filter((m): m is [Key, Moment] => !!m);
  const other = (hype ? d.more_best.filter((f) => f.got / f.cost >= 1.2 || f.got - f.cost >= 50) : d.more_worst.filter((f) => f.got / f.cost <= 0.85)).map((f): [Key, Moment] => ['flip', flip(f)]);
  const [first, rest] = [all.slice(0, 3), all.slice(3)];
  const six = [...first, ...[other[0], rest[0], other[1], rest[1], rest[2]].filter((m) => !!m).slice(0, 3)];
  // plain totals are fine in between, but a minute needs real stories
  const stories = six.filter(([key]) => key === 'flip' || key === 'run' || key === 'liq' || key === 'early' || key === 'day').length;

  const weekends = d.days.filter((n, i) => n > 0 && weekday(i) % 6 === 0).length;
  const habits: ([string, string] | false)[] = [
    weekends >= 3 && [plural(weekends, 'DAY', more || (d.days_from === d.first_day ? '' : '+')), hype ? 'AT WORK ON A WEEKEND' : 'LOST TO WEEKENDS'],
    d.tx_count >= d.active * 2 && [count(d.tx_count / d.active), 'PER ACTIVE DAY'],
    !!p && p.closes >= 10 && [count(p.closes), 'PERPS CLOSED'],
  ];
  const quick: ([string, string, Key?] | false)[] = hype
    ? [
        !!p && p.volume >= 1e4 && [money(p.volume), 'TRADED ON PERPS'],
        [txs, 'TRANSACTIONS', 'tx'],
        !!p && p.wins >= 10 && [count(p.wins), 'WINNING CLOSES'],
        d.streak >= 5 && [plural(d.streak, 'DAY', more), 'WITHOUT A DAY OFF', 'streak'],
        d.coins >= 3 && [plural(d.coins, 'COIN', more), 'TRADED'],
        d.swaps >= 5 && [atLeast(d.swaps), 'COIN SWAPS'],
        [plural(d.active, 'DAY', more), 'ON CHAIN', 'active'],
        [atLeast(d.busiest.count), 'IN ONE DAY', 'busiest'],
        d.complete && [since, 'HERE SINCE'],
        [`${worked}%`, 'WENT THROUGH'],
        [plural(d.streak, 'DAY', more), 'LONGEST STREAK', 'streak'],
        !!p?.best_day && p.best_day.usd >= 20 && [`+${money(p.best_day.usd)}`, 'BEST PERPS DAY', 'day'],
        ...habits,
      ]
    : [
        !!p && p.loss_run.length >= 3 && [`${p.loss_run.length} LOSSES`, 'IN A ROW', 'run'],
        d.failed >= 5 && [atLeast(d.failed), 'FAILED', 'failed'],
        !!p && p.fees >= 5 && [money(p.fees), 'PAID IN FEES'],
        !!p?.worst_day && p.worst_day.usd <= -10 && [`−${money(p.worst_day.usd)}`, 'IN ONE DAY', 'day'],
        d.gap >= 3 && [plural(d.gap, 'DAY', more), 'MISSING', 'gap'],
        [atLeast(d.busiest.count), 'IN ONE DAY', 'busiest'],
        d.coins >= 1 && [plural(d.coins, 'COIN', more), 'TRADED. WHY?'],
        [txs, 'TRANSACTIONS', 'tx'],
        Number(d.fees_sol) > 0 && [`${Number(Number(d.fees_sol).toPrecision(2))}${more} SOL`, 'BURNED ON FEES'],
        [plural(d.active, 'DAY', more), 'OF THIS', 'active'],
        d.complete && idle > 0 && [plural(idle, 'DAY'), 'DOING NOTHING'],
        ['0', 'LESSONS LEARNED', 'none'],
        ['0', 'REFUNDS'],
        ...habits,
      ];
  const ready = quick.filter((q): q is [string, string, Key?] => !!q).filter((q, i, list) => !q[2] || list.findIndex((other) => other[2] === q[2]) === i);
  const pick = (chosen: [Key, Moment][], n: number) => {
    const told = new Set<Key | undefined>(chosen.map(([key]) => key));
    // what already has its own moment only comes back when a quiet wallet has nothing else
    return [...ready.filter((q) => !told.has(q[2])), ...ready.filter((q) => told.has(q[2]))].slice(0, n).map(([n, s]): [string, string] => [n, s]);
  };
  const minute = stories >= 3 && six.length === 6 && ready.length >= 10;
  const picked = minute ? six : first;
  const hits = pick(picked, minute ? 10 : 5);

  const rows: ([string, string] | false)[] = hype
    ? [
        ['TRANSACTIONS', txs],
        ['DAYS ACTIVE', atLeast(d.active)],
        !!d.best && d.best.got / d.best.cost >= 2 && ['BEST FLIP', `x${(d.best.got / d.best.cost).toFixed(1)}`],
        !!p && p.wins > 0 && ['WINNING CLOSES', count(p.wins)],
        !!p && p.win_run.length >= 3 && ['WINS IN A ROW', String(p.win_run.length)],
        !!p && p.volume >= 1000 && ['TRADED ON PERPS', money(p.volume)],
        ['LONGEST STREAK', plural(d.streak, 'DAY', more)],
        d.coins > 0 && ['COINS TRADED', atLeast(d.coins)],
        ['BUSIEST DAY', atLeast(d.busiest.count)],
        d.complete && ['HERE SINCE', since],
        ['WENT THROUGH', `${worked}%`],
      ]
    : [
        liquidations.length > 0 && ['LIQUIDATED', `${liquidations.length}x`],
        !!p && p.loss_run.length >= 3 && ['LOSSES IN A ROW', String(p.loss_run.length)],
        !!p?.worst_day && ['WORST PERPS DAY', `-${money(p.worst_day.usd)}`],
        ['FAILED TXS', atLeast(d.failed)],
        !!p && p.fees >= 1 && ['PERP FEES PAID', money(p.fees)],
        !!d.worst && ['WORST SALE', `-${money(d.worst.cost - d.worst.got)}`],
        ['BUSIEST DAY', atLeast(d.busiest.count)],
        d.gap > 0 && ['LONGEST NAP', plural(d.gap, 'DAY', more)],
        ['NETWORK FEES', `${Number(Number(d.fees_sol).toPrecision(2))}${more} SOL`],
        ['TRANSACTIONS', txs],
        ['DAYS ACTIVE', atLeast(d.active)],
      ];
  const lines = rows.filter((r): r is [string, string] => !!r).slice(0, hype ? 6 : 5);
  if (!hype) lines.push(['LESSONS LEARNED', '0']);

  const swing = hype ? d.best : d.worst;
  const turned = swing && `TURNED ${money(swing.cost)} INTO ${money(swing.got)}`;
  const cards = hype
    ? ['IN A WORLD OF PAPER HANDS', 'ONE WALLET', turned || 'KEPT SHOWING UP', p && p.win_run.length >= 3 ? `${p.win_run.length} WINS IN A ROW` : `${plural(d.active, 'DAY', more)} ON CHAIN`, `${txs} TRANSACTIONS`, 'NO SLEEP.', 'NO FEAR.', 'NO REFUNDS.']
    : ['IN A WORLD OF EASY MONEY', 'ONE WALLET', turned || 'HAD OTHER IDEAS', liquidations.length > 0 ? plural(liquidations.length, 'LIQUIDATION') : `${plural(d.active, 'DAY', more)} OF THIS`, d.failed >= 5 ? `${atLeast(d.failed)} FAILED TRANSACTIONS` : `${txs} TRANSACTIONS`, 'NO SLEEP.', 'NO PLAN.', 'NO REFUNDS.'];

  // the wallet's lines are true; everyone else is there for the jokes, and there are enough of those for any wallet
  type Note = [string, string];
  const MAMA = 'Mama ❤️';
  const chat = 'Group chat';
  const lost = liquidations.map(([coin, side, usd]): Note => ['Wallet', `${coin} ${side} liquidated. −$${usd.toFixed(2)}`]);
  const traded: Note[] = swing ? [['Wallet', `Bought for ${money(swing.cost)}.`], ['Wallet', `Sold for ${money(swing.got)}.`], [chat, hype ? 'HOW' : 'ouch']] : [];
  const notes: Note[] = hype
    ? [
        [MAMA, 'Are you still awake?'], ...traded, ...(p && p.win_run.length >= 3 ? [['Wallet', `${p.win_run.length} wins in a row.`] as Note] : []),
        [chat, 'what are we buying'], [MAMA, 'Proud of you x'], ['Wallet', `${txs} transactions.`], [chat, 'send the wallet'], ['Ex', 'hey stranger'], [chat, 'SEND THE WALLET'], ['Boss', 'Are you coming in today?'],
        [chat, 'not coming in lol'], [MAMA, 'Eat something please'], ['Bank', 'Is this really you?'], [chat, 'legend'], ['Landlord', 'Rent early?? Thank you'], [MAMA, 'Go to bed x'], [chat, 'never go to bed'], ['Boss', 'Hello?'],
      ]
    : [
        [MAMA, 'Up late again?'], ...lost.slice(0, 2), ...(lost.length > 0 ? [[MAMA, 'What does liquidated mean?'] as Note] : []), ...(lost.length > 1 && d.early ? [] : traded),
        ...(d.early ? [['Wallet', `Sold ${symbol}.`], [chat, `${symbol} went up after you sold lol`]] as Note[] : []), ...(d.failed > 1 ? [['Wallet', 'Transaction failed.'], ['Wallet', 'Transaction failed.']] as Note[] : []),
        [MAMA, 'Dinner’s at 6. Please come outside.'], ...lost.slice(2, 4), [chat, 'are you ok'], [MAMA, 'Your cousin got a real job'], ['Ex', 'saw the wallet. wow'], [chat, 'delete the app'], ['Bank', 'Is everything alright?'],
        ['Wallet', `${txs} transactions.`], [chat, 'for what'], ['Boss', 'You’re on mute'], [MAMA, 'Your room is still here x'], ['Landlord', 'Rent?'], [chat, 'bro'], [chat, 'BRO'], [MAMA, 'Call me'],
      ];

  // any word can win, but the same wallet always gets the same one, so the film, the file and the link agree
  const reel = hype ? HYPE : ROAST;
  const lands = [...id].reduce((n, letter) => (n * 31 + letter.charCodeAt(0)) >>> 0, 7) % reel.length;
  return {
    seconds: minute ? 60 : 35, mode, accent: hype ? '#34d399' : '#ff3b5c', name: label, date: dayName(Math.floor(d.made / DAY)), days: d.days,
    from: d.days_from, before: Math.max(0, d.tx_count - d.days.reduce((n, day) => n + day, 0)), first: d.complete && d.days_from === d.first_day, more, look, cards, notes: notes.slice(0, 15), moments: picked.map(([, moment]) => moment), hits, reel: [...reel.slice(lands + 1), ...reel.slice(0, lands + 1)],
    receipt: hype ? { title: 'VICTORY LAP', rows: lines, total: 'LEGENDARY', stamp: STAMPS[look]?.[0] ?? 'CERTIFIED' } : { title: 'WALK OF SHAME', rows: lines, total: 'PAIN', stamp: STAMPS[look]?.[1] ?? 'REKT' },
  };
}
