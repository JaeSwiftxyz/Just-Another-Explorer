import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { filmSlug } from '../lib/films';
import { shortId } from '../lib/format';
import { createFilm } from '../lib/lapFilm';
import { lapScript, POSTER, type LapLook, type LapMode, type LapScript } from '../lib/lapScript';
import { canMakeVideo, lapFonts, lapSound, lapVideo } from '../lib/lapVideo';
import { shareUrl } from '../lib/share';
import { useClip } from '../lib/useClip';
import type { useLap } from '../lib/useLap';

function Player({ id, script, onRestyle, children }: { id: string; script: LapScript; onRestyle: () => void; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useMemo(() => createFilm(), []);
  const stop = useRef<() => void>(() => {});
  const alive = useRef(true);
  const [playing, setPlaying] = useState(false);
  const [making, setMaking] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const [copied, setCopied] = useState(false);
  const [video, setVideo] = useState('');
  const slug = filmSlug(script.mode, script.look);
  const link = `${window.location.origin}/video/${slug}/${id}`;
  const clip = useClip(slug, id);
  const [wanted, setWanted] = useState(false);
  const fileName = `${script.mode === 'hype' ? 'victory-lap' : 'walk-of-shame'}-${script.look}-${script.name.replace(/[^a-z0-9.-]+/gi, '')}.mp4`;

  const draw = (t: number, blur?: number) => {
    const ctx = canvas.current?.getContext('2d', { alpha: false });
    if (ctx) film(ctx, script, t, blur);
  };
  useEffect(() => {
    alive.current = true;
    draw(POSTER[script.look]);
    void lapFonts().then(() => alive.current && draw(POSTER[script.look]));
    return () => {
      alive.current = false;
      stop.current();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script]);
  useEffect(() => () => URL.revokeObjectURL(video), [video]);

  const play = async () => {
    if (playing) return stop.current();
    setPlaying(true);
    const audio = new AudioContext(); // made inside the click, or phones keep it silent
    let on = true;
    stop.current = () => {
      if (!on) return;
      on = false;
      void audio.close();
      stop.current = () => {};
      if (alive.current) {
        setPlaying(false);
        draw(POSTER[script.look]);
      }
    };
    const end = stop.current;
    let from = performance.now() / 1000;
    let clock = () => performance.now() / 1000 - from;
    try {
      void audio.resume();
      const [bytes] = await Promise.all([lapSound(script), lapFonts()]);
      const source = audio.createBufferSource();
      source.buffer = await audio.decodeAudioData(bytes.buffer as ArrayBuffer);
      if (!on) return;
      source.connect(audio.destination);
      from = audio.currentTime + 0.06;
      source.start(from, 1024 / 48000);
      clock = () => audio.currentTime - from - (audio.outputLatency || 0);
    } catch {
      from = performance.now() / 1000; // no sound is still a film
    }
    if (!on) return;
    let blur = 3;
    const frame = () => {
      if (!on) return;
      const t = clock();
      if (t >= script.seconds) return end();
      const before = performance.now();
      draw(Math.max(0, t), blur);
      // slower machines get less motion blur rather than dropped frames
      if (performance.now() - before > 12 && blur > 1) blur--;
      requestAnimationFrame(frame);
    };
    frame();
  };

  const make = async () => {
    stop.current();
    setProblem('');
    setMaking(0);
    try {
      const file = await lapVideo(script, (part) => alive.current && setMaking(part), () => !alive.current);
      if (!file || !alive.current) return;
      const url = URL.createObjectURL(file);
      setVideo(url);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
    } catch {
      if (alive.current) setProblem('This browser could not make the video. Try an up-to-date Chrome, Edge or Safari on a computer.');
    }
    if (alive.current) setMaking(null);
  };

  const copy = async () => {
    setWanted(false);
    try {
      await navigator.clipboard.writeText(link);
      if (alive.current) setCopied(true);
      setProblem(clip.state === 'failed' ? 'The link works, but this video is not ready for Discord, so it shows a picture there instead of playing.' : '');
    } catch {
      setProblem('It is ready. Press Copy link once more.'); // Safari only copies straight after a press
    }
  };
  useEffect(() => {
    if (wanted && clip.state !== 'making') void copy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, clip.state]);

  const last = script.reel[script.reel.length - 1].toLowerCase();
  const title = script.mode === 'hype' ? 'victory lap' : 'walk of shame';
  return (
    <>
      <div className="lap-stage">
        <canvas ref={canvas} width={1920} height={1080} role="img" aria-label={`${title}: ${script.receipt.rows.map((r) => r.join(' ')).join(', ')}`} />
        <button type="button" className={playing ? 'lap-play on' : 'lap-play'} disabled={making !== null} onClick={() => void play()} aria-label={playing ? 'Stop the film' : 'Play the film, with sound'}>
          <span>
            <svg viewBox="0 0 11 12" aria-hidden="true">
              <path d="M1 .8v10.4L10.4 6z" />
            </svg>
          </span>
        </button>
      </div>
      <div className="lap-actions">
        <button type="button" className="button" disabled={making !== null} onClick={onRestyle}>
          See another style
        </button>
        {video ? (
          <a className="button primary" href={video} download={fileName}>
            Save the video again
          </a>
        ) : (
          <button type="button" className="button primary" disabled={making !== null || !canMakeVideo()} onClick={() => void make()}>
            {making === null ? 'Download video' : `Making your video, ${Math.round(making * 100)}%`}
          </button>
        )}
        <a className="button" href={shareUrl(`Just another ${last}. This Solana wallet’s ${title}:`, link)} target="_blank" rel="noopener noreferrer">
          Share on X
        </a>
        <button type="button" className="button" disabled={wanted} onClick={() => (clip.state === 'making' ? setWanted(true) : void copy())}>
          {wanted ? 'Getting it ready for Discord' : copied ? 'Link copied' : 'Copy link'}
        </button>
        {children}
      </div>
      <p className="muted small" role="status">
        {problem || (!canMakeVideo() ? 'This browser can play the film but not save it. Open the page in an up-to-date Chrome, Edge or Safari to download it.' : making !== null ? 'Your browser is making the file. Keep this tab open until it finishes.' : wanted ? `${clip.ahead ? `${clip.ahead} more ${clip.ahead === 1 ? 'video is' : 'videos are'} being made first. ` : ''}The link copies itself once the video can play in Discord.` : '')}
      </p>
    </>
  );
}

const STAGE = { history: 'transactions read so far', perps: 'transactions read. Now its perps trades', prices: 'transactions read. Now looking up what everything was worth' };

/** One wallet's film with everything around it: the wait while its history is read, the player and the small print. Extra buttons go in as children. */
export default function LapFilm({ id, mode, look, lap: { facts, progress }, onRestyle, children }: { id: string; mode: LapMode; look: LapLook; lap: ReturnType<typeof useLap>; onRestyle: () => void; children?: ReactNode }) {
  const script = useMemo(() => (facts ? lapScript(facts, mode, facts.name || shortId(id), id, look) : null), [facts, mode, id, look]);
  return (
    <div style={{ '--lap': mode === 'hype' ? '#34d399' : '#ff3b5c' } as React.CSSProperties}>
      {script ? (
        <Player key={`${id}-${mode}-${look}`} id={id} script={script} onRestyle={onRestyle}>
          {children}
        </Player>
      ) : (
        <div className="lap-stage">
          <div className="lap-wait" role="status">
            {facts ? (
              <p>
                {facts.complete
                  ? `Not enough history for a film yet. It needs at least 10 transactions over two days, and this wallet has ${facts.tx_count} over ${facts.active}.`
                  : `This wallet is too busy for a film. Its newest ${facts.tx_count.toLocaleString('en-US')} transactions, the most read here, all happened in one day.`}
              </p>
            ) : (
              <>
                <strong>{(progress?.read ?? 0).toLocaleString('en-US')}</strong>
                <p>{progress ? STAGE[progress.stage] : 'Opening the wallet'}</p>
                <p className="small">Most wallets take a few seconds. A very busy one can take half a minute.</p>
              </>
            )}
          </div>
        </div>
      )}
      {facts && script && (
        <p className="muted small lap-notes">
          Every number comes from public records: {facts.complete ? 'all' : 'the newest'} {facts.tx_count.toLocaleString('en-US')} transactions of this wallet{facts.perps && ', plus its perps trades on Jupiter, Phoenix and Pacifica'}.
          {!facts.perps_read && ' Not all of its perps trades could be read, so some are missing.'} A profit or loss is what one sale brought in against what those coins cost on average, in dollars on the day. Perps profits and losses are the ones each app reports. Other perps apps, and Pacifica accounts set to private, are not counted.
          {mode === 'hype' && ' This film only picks good moments, so it does not say whether the wallet is up overall.'}
          {look === 'phone' && ' The messages from people are jokes. Only the ones from the wallet are real.'}
        {look !== 'phone' && look !== 'days' && ' Anything people say in it is a joke.'}
        </p>
      )}
    </div>
  );
}
