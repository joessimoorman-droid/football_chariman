import { formatMoney, playerClub } from '../game/engine';
import { CONTINENTAL_NAME } from '../game/cups';
import type { GameState } from '../game/types';
import { Badge, Card } from './common';

/** The game's win condition: shown once, when the club wins the Continental Champions Cup. */
export function VictoryScreen({ g, onKeepPlaying, onExit }: { g: GameState; onKeepPlaying: () => void; onExit: () => void }) {
  const v = g.victory!;
  const club = playerClub(g);
  const history = club.history;
  const promotions = g.trophies.filter((t) => t.startsWith('Promotion')).length;
  const titles = g.trophies.filter((t) => !t.startsWith('Promotion'));
  const startTier = history[0]?.tier ?? 5;
  const signings = g.transferLog
    .filter((t) => t.direction === 'in')
    .sort((a, b) => b.fee - a.fee)
    .slice(0, 3)
    .map((t) => `${t.playerName} (${t.fee ? formatMoney(g, t.fee) : 'free'})`);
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
      <Card title="The journey">
        <div className="kv">
          <span>Seasons in charge</span>
          <b>{v.seasons}</b>
        </div>
        <div className="kv">
          <span>Promotions</span>
          <b>{promotions}</b>
        </div>
        <div className="kv">
          <span>Fans</span>
          <b>{club.fanbase.toLocaleString()}</b>
        </div>
        <div className="kv">
          <span>Ground</span>
          <b>
            {g.stadium.name}, {club.stadiumCapacity.toLocaleString()}
          </b>
        </div>
        <div className="kv">
          <span>Biggest signings</span>
          <b>{signings.length ? signings.join(', ') : 'None'}</b>
        </div>
      </Card>
      <Card title="Trophy cabinet">
        <ul className="plain-list trophy-list">
          {titles.map((t) => (
            <li key={t}>🏆 {t}</li>
          ))}
        </ul>
      </Card>
      <button className="btn primary big" onClick={onKeepPlaying}>
        Keep playing ▸
      </button>
      <button className="btn big ghost" onClick={onExit}>
        Save and go to the menu
      </button>
    </div>
  );
}
