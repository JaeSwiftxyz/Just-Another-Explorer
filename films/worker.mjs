// Makes the small copies of the wallet films that Discord plays inside a chat, with the same drawing code as the page.
// lib/clip.php leaves an empty file named after each film in <clips>/queue; systemd starts this whenever that folder has something in it.
//   node worker.mjs <clips folder>
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { fork, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { shortId } from '../frontend/src/lib/format.ts';
import { createFilm } from '../frontend/src/lib/lapFilm.ts';
import { lapScript, POSTER, soundOf } from '../frontend/src/lib/lapScript.ts';

const WIDTH = 1280, HEIGHT = 720, FPS = 30, BLUR = 3;
const CUTS = { 35: [0, 18, 26.5, 35], 60: [0, 20, 33, 46, 60] }; // one process each; the calm opening draws faster, so its part is longer
const KEEP_BYTES = 20e9;
const SITE = process.env.SITE ?? 'https://justanotherexplorer.com';
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const films = JSON.parse(readFileSync(here('../lib/films.json'), 'utf8'));

function painter(work) {
  for (const [file, name] of [['archivo-black', 'Archivo Black'], ['plex-mono-500', 'IBM Plex Mono'], ['plus-jakarta-sans-latin', 'Plus Jakarta Sans']]) {
    if (!GlobalFonts.registerFromPath(here(`../frontend/public/fonts/${file}.woff2`), name)) throw new Error(`font ${file}`);
  }
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  const { slug, id, facts } = JSON.parse(readFileSync(`${work}/job.json`, 'utf8'));
  const { mode, look } = films[slug];
  const script = lapScript(facts, mode, facts.name || shortId(id), id, look);
  if (!script) throw new Error('not enough history');
  const canvas = createCanvas(WIDTH, HEIGHT), ctx = canvas.getContext('2d', { alpha: false });
  const film = createFilm(WIDTH / 1920, false); // the server has no emoji font
  return { canvas, look, seconds: script.seconds, draw: (time) => film(ctx, script, time, BLUR) };
}

const ended = (child, what) => new Promise((done, fail) => child.on('error', fail).on('close', (code) => (code === 0 ? done() : fail(new Error(`${what} ended with ${code}`)))));
const ffmpeg = (args, stdin = 'ignore') => spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: [stdin, 'inherit', 'inherit'] });

async function part(work, k) {
  const { canvas, seconds, draw } = painter(work), cuts = CUTS[seconds];
  const out = ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${WIDTH}x${HEIGHT}`, '-r', `${FPS}`, '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-maxrate', '4M', '-bufsize', '8M', '-pix_fmt', 'yuv420p', `${work}/part-${k}.mp4`], 'pipe');
  const done = ended(out, 'ffmpeg');
  for (let i = cuts[k] * FPS; i < cuts[k + 1] * FPS; i++) {
    draw(i / FPS);
    if (!out.stdin.write(Buffer.from(canvas.data()))) await Promise.race([new Promise((drained) => out.stdin.once('drain', drained)), done]);
  }
  out.stdin.end();
  await done;
}

/** Whatever the page has already read is saved on the site; a wallet nobody has opened is read now. */
async function readFacts(id) {
  for (const until = Date.now() + 180_000; Date.now() < until; await new Promise((done) => setTimeout(done, 600))) {
    const res = await fetch(`${SITE}/api/address/${id}/lap`, { signal: AbortSignal.timeout(30_000) });
    const got = await res.json();
    if (!got.ok) throw new Error(`facts: ${got.error}`);
    if (got.done) return got;
  }
  throw new Error('facts took too long');
}

async function make(clips, name) {
  const [, slug, id] = name.match(/^([a-z-]+)-([1-9A-HJ-NP-Za-km-z]{32,44})$/) ?? [];
  if (!films[slug]) throw new Error('not a film');
  const work = `${clips}/work`;
  writeFileSync(`${work}/job.json`, JSON.stringify({ slug, id, facts: await readFacts(id) }));
  const { canvas, look, seconds, draw } = painter(work);
  draw(POSTER[look]);
  writeFileSync(`${work}/still.jpg`, canvas.toBuffer('image/jpeg', 85));
  const parts = CUTS[seconds].slice(1).map((_, k) => k);
  await Promise.all(parts.map((k) => ended(fork(fileURLToPath(import.meta.url), ['--part', work, `${k}`], { timeout: 180_000 }), `part ${k}`)));
  writeFileSync(`${work}/parts.txt`, parts.map((k) => `file part-${k}.mp4\n`).join(''));
  await ended(ffmpeg(['-f', 'concat', '-i', `${work}/parts.txt`, '-i', here(`../frontend/src/assets/lap-${soundOf(look)}${seconds === 60 ? '-60' : ''}.aac`), '-map', '0:v', '-map', '1:a', '-c', 'copy', '-t', `${seconds}`, '-movflags', '+faststart', `${work}/film.mp4`]), 'joining');
  renameSync(`${work}/still.jpg`, `${clips}/${name}.jpg`);
  renameSync(`${work}/film.mp4`, `${clips}/${name}.mp4`); // last, because this one says it is ready
}

/** Old links keep playing until the folder is full; then the oldest films go first. */
function tidy(clips) {
  const all = readdirSync(clips).filter((f) => f.endsWith('.mp4')).map((f) => ({ f, ...statSync(`${clips}/${f}`) })).sort((a, b) => b.mtimeMs - a.mtimeMs);
  let size = 0;
  for (const { f, size: bytes } of all) if ((size += bytes) > KEEP_BYTES) for (const old of [f, f.replace('.mp4', '.jpg')]) rmSync(`${clips}/${old}`, { force: true });
}

async function run(clips) {
  const queue = `${clips}/queue`, work = `${clips}/work`;
  for (;;) {
    const [name] = readdirSync(queue).map((f) => [f, statSync(`${queue}/${f}`).mtimeMs]).sort((a, b) => a[1] - b[1])[0] ?? [];
    if (!name) return;
    const from = Date.now();
    try {
      // a folder left behind means the last run died on this film, and it would only die again
      if (existsSync(`${work}/${name}`)) throw new Error('died last time');
      rmSync(work, { recursive: true, force: true });
      mkdirSync(`${work}/${name}`, { recursive: true });
      await make(clips, name);
      rmSync(`${clips}/${name}.failed`, { force: true });
      console.log(`${name} made in ${((Date.now() - from) / 1000).toFixed(1)} s`);
    } catch (e) {
      console.error(`${name} failed: ${e.message}`);
      writeFileSync(`${clips}/${name}.failed`, '');
    }
    rmSync(work, { recursive: true, force: true });
    rmSync(`${queue}/${name}`, { force: true });
    tidy(clips);
  }
}

const [mode, work, k] = process.argv.slice(2);
if (mode === '--part') await part(work, Number(k));
else await run(mode);
