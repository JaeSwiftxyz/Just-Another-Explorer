import { Link, useParams, useSearchParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import { LapLink } from '../components/LapButtons';
import LapFilm from '../components/LapFilm';
import PageTransition from '../components/PageTransition';
import { shortId } from '../lib/format';
import { LOOKS, type LapMode } from '../lib/lapScript';
import { useLap } from '../lib/useLap';
import { usePageMeta } from '../lib/usePageMeta';

export default function LapPage({ mode }: { mode: LapMode }) {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const look = LOOKS.find((l) => l === params.get('style')) ?? LOOKS[0];
  const lap = useLap(id);
  const title = mode === 'hype' ? 'Victory lap' : 'Walk of shame';
  usePageMeta(`${title} ${shortId(id)} · Just Another Explorer`, `The ${mode === 'hype' ? 'best' : 'worst'} moments of a Solana wallet, turned into a 35 second film.`);
  if (lap.error) return <PageTransition><ErrorPanel error={lap.error} onRetry={lap.retry} /></PageTransition>;
  return (
    <PageTransition>
      <div className="lap-head">
        <div>
          <h1>{title}</h1>
          <p className="muted">
            {mode === 'hype' ? 'The best moments of' : 'The worst moments of'} <span className="mono">{lap.facts?.name || shortId(id)}</span>, in 35 seconds. It flashes a lot, and it has sound.
          </p>
        </div>
        <Link to={`/address/${id}`} className="button">
          Back to the wallet
        </Link>
      </div>
      <LapFilm id={id} mode={mode} look={look} lap={lap} onRestyle={() => setParams({ style: LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length] }, { replace: true, preventScrollReset: true })}>
        <LapLink address={id} mode={mode === 'hype' ? 'roast' : 'hype'} />
      </LapFilm>
    </PageTransition>
  );
}
