import films from '../../../lib/films.json';
import type { LapLook, LapMode } from './lapScript';

export type Film = { slug: string; mode: LapMode; look: LapLook; name: string; line: string };
/** The named films. lib/films.json is shared with the server, which titles their links and makes their Discord copies. */
export const FILMS = Object.entries(films).map(([slug, film]) => ({ slug, ...film }) as Film);
export const filmSlug = (mode: LapMode, look: LapLook) => FILMS.find((f) => f.mode === mode && f.look === look)!.slug;
