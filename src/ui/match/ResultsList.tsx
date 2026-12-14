import type { GameState, MatchResult } from '../../game/types';
import { Badge } from '../common';
import { anyClub } from '../../game/cups';
import { ClubLink } from '../pages/PlayerHistory';

export function ResultsList({ g, results }: { g: GameState; results: MatchResult[] }) {
  return (
    <div className="results">
      {results.map((r) => {
        const h = anyClub(g, r.home);
        const a = anyClub(g, r.away);
        const mine = h.isPlayer || a.isPlayer;
        return (
          <div key={r.fixtureId} className={`result-row ${mine ? 'mine' : ''}`}>
            <ClubLink g={g} id={r.home} className="res-team home">
              {h.shortName} <Badge badge={h.badge} kit={h.kit} size={20} />
            </ClubLink>
            <span className="res-score">
              {r.homeGoals} - {r.awayGoals}
            </span>
            <ClubLink g={g} id={r.away} className="res-team">
              <Badge badge={a.badge} kit={a.kit} size={20} /> {a.shortName}
            </ClubLink>
          </div>
        );
      })}
    </div>
  );
}
