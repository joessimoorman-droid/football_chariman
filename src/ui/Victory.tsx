import { playerClub } from '../game/engine';
import { CONTINENTAL_NAME } from '../game/cups';
import type { GameState } from '../game/types';
import { Badge } from './common';
import { CareerReport } from './CareerReport';

/** The game's win condition: shown once, when the club wins the Continental Champions Cup. */
export function VictoryScreen({ g, onKeepPlaying, onExit }: { g: GameState; onKeepPlaying: () => void; onExit: () => void }) {
  const v = g.victory!;
  const club = playerClub(g);
  const history = club.history;
  const startTier = g.record?.start?.tier ?? history[0]?.tier ?? 5;
  return (
    <div className="stack victory">
      <div className="victory-hero" style={{ background: club.kit.primary, color: 'var(--kit1-text)' }}>
        <div className="victory-stars" aria-hidden="true">
          ★ ★ ★
        </div>
        <Badge badge={club.badge} kit={club.kit} size={96} />
        <h1>Champions of the continent!</h1>
        <p>
          {club.name} have won the {CONTINENTAL_NAME}.
        </p>
        <p className="victory-sub">
          {v.seasons} season{v.seasons === 1 ? '' : 's'} after {g.chairmanName} took over a tier {startTier} club, they are the best side in eight nations. You have
          completed Football Chairman.
        </p>
      </div>
      <div className="desk-grid">
        <CareerReport g={g} />
      </div>
      <button className="btn primary big" onClick={onKeepPlaying}>
        Keep playing ▸
      </button>
      <button className="btn big ghost" onClick={onExit}>
        Save and go to the menu
      </button>
    </div>
  );
}
