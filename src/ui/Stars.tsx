import { nationStars } from '../game/nations';
import type { NationId } from '../game/types';

/** A nation's difficulty as one to five stars: more stars, a harder climb. */
export function Stars({ nation }: { nation: NationId }) {
  const n = nationStars(nation);
  return (
    <span className="stars" role="img" aria-label={`Difficulty ${n} of 5`}>
      {'★'.repeat(n)}
      <span className="off">{'★'.repeat(5 - n)}</span>
    </span>
  );
}
