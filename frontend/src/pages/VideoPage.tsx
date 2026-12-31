import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import LapFilm from '../components/LapFilm';
import PageNotes from '../components/PageNotes';
import PageTransition from '../components/PageTransition';
import { shortId } from '../lib/format';
import { FILMS, type Film } from '../lib/films';
import type { LapMode } from '../lib/lapScript';
import { findId } from '../lib/names';
import { useLap } from '../lib/useLap';
import { PAGES, usePageMeta } from '../lib/usePageMeta';

const SIDES = [
  { mode: 'hype', button: 'Show me the good', title: 'Victory laps' },
  { mode: 'roast', button: 'Show me the bad', title: 'Walks of shame' },
] as const;
const of = (mode: LapMode) => FILMS.filter((f) => f.mode === mode);

/** /video, /video/<wallet> with its twenty films, and /video/<film>/<wallet> with one of them playing. */
export default function VideoPage() {
  const { a = '', b = '' } = useParams();
  const film = FILMS.find((f) => f.slug === a);
  const id = film ? b : a;
  const navigate = useNavigate();
  const lap = useLap(id);
  const [text, setText] = useState(id);
  const [problem, setProblem] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const who = lap.facts?.name || shortId(id);
  usePageMeta(film && id ? `${film.name}: ${who} | Just Another Explorer` : id ? `Videos of ${who} | Just Another Explorer` : PAGES['/video'].title, film && id ? film.line : PAGES['/video'].description);
  useEffect(() => setText(id), [id]);
  useEffect(() => {
    // the list of films sits under the player, so picking one has to bring the player back
    if (film && id) stage.current?.scrollIntoView({ block: 'nearest' });
  }, [film, id]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const mode = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'roast' ? 'roast' : 'hype';
    const found = await findId(text);
    if (found.type !== 'address') return setProblem(found.problem ?? 'That needs to be a full Solana wallet address or a .sns name.');
    setProblem('');
    navigate(`/video/${of(mode)[0].slug}/${found.id}`);
  }
  const another = (now: Film) => {
    const same = of(now.mode);
    navigate(`/video/${same[(same.indexOf(now) + 1) % same.length].slug}/${id}`, { replace: true });
  };

  return (
    <PageTransition>
      <h1>{PAGES['/video'].heading}</h1>
      <p className="muted swap-intro">Any Solana wallet, turned into a video of up to a minute. The good, or the bad. They flash a lot, and they have sound.</p>
      <form className="neu-raised card compare-form video-form" onSubmit={(e) => void submit(e)}>
        <label>
          <span className="label">Whose wallet?</span>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste an address or .sns name" autoComplete="off" spellCheck={false} />
        </label>
        <div className="video-go">
          {SIDES.map((side) => (
            <button key={side.mode} type="submit" value={side.mode} className={`button video-${side.mode}`}>
              {side.button}
            </button>
          ))}
        </div>
        {problem && (
          <p className="small swap-warn" role="alert">
            {problem}
          </p>
        )}
      </form>
      {id && lap.error ? (
        <ErrorPanel error={lap.error} onRetry={lap.retry} />
      ) : (
        id && (
          <>
            <div className="lap-head">
              <h2>
                {film ? film.name : 'Pick a video'} <span className="muted mono">{who}</span>
              </h2>
              <Link to={`/address/${id}`} className="button">
                See the wallet
              </Link>
            </div>
            <div ref={stage} className="video-stage">
              {film && <LapFilm id={id} mode={film.mode} look={film.look} lap={lap} onRestyle={() => another(film)} />}
            </div>
            <div className="video-list">
              {SIDES.map((side) => (
                <section key={side.mode} aria-label={side.title}>
                  <h2>{side.title}</h2>
                  {of(side.mode).map((f) => (
                    <Link key={f.slug} to={`/video/${f.slug}/${id}`} className={`button video-${side.mode}`} aria-current={f === film ? 'page' : undefined}>
                      <strong>{f.name}</strong>
                      <span>{f.line}</span>
                    </Link>
                  ))}
                </section>
              ))}
            </div>
          </>
        )
      )}
      <PageNotes path="/video" />
    </PageTransition>
  );
}
