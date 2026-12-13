import type { GameState, MatchResult } from '../../game/types';
import { Badge } from '../common';

export function ResultsList({ g, results }: { g: GameState; results: MatchResult[] }) {
  return (
    <div className="results">
      {results.map((r) => {
        const h = g.clubs[r.home];
        const a = g.clubs[r.away];
        const mine = h.isPlayer || a.isPlayer;
        return (
          <div key={r.fixtureId} className={`result-row ${mine ? 'mine' : ''}`}>
            <span className="res-team home">
              {h.shortName} <Badge badge={h.badge} kit={h.kit} size={20} />
            </span>
            <span className="res-score">
              {r.homeGoals} - {r.awayGoals}
            </span>
            <span className="res-team">
              <Badge badge={a.badge} kit={a.kit} size={20} /> {a.shortName}
            </span>
          </div>
        );
      })}
    </div>
  );
}
