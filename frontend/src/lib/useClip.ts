import { useEffect, useState } from 'react';
import { ApiRequestError, fetchClip, type Clip } from './api';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Has the server make the copy Discord plays as soon as a film is on screen, so it is usually done before anyone copies the link. */
export function useClip(slug: string, id: string): Clip {
  const [clip, setClip] = useState<Clip>({ state: 'making' });
  useEffect(() => {
    let live = true;
    setClip({ state: 'making' });
    void (async () => {
      await wait(800); // flicking past a style should not cost the server a film
      for (let misses = 0; live; await wait(1500)) {
        try {
          const got = await fetchClip(slug, id);
          if (!live) return;
          setClip(got);
          if (got.state !== 'making') return;
          misses = 0;
        } catch (e) {
          if ((e instanceof ApiRequestError && e.status === 429) || ++misses > 3) {
            if (live) setClip({ state: 'failed' });
            return;
          }
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [slug, id]);
  return clip;
}
