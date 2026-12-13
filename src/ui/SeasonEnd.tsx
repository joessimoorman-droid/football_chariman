import { beginNextSeason, ordinal, playerClub } from '../game/engine';
import { cupSeasonNotes } from '../game/cups';
import { Card } from './common';
import type { ScreenProps } from './GameShell';

const OUTCOME_TEXT = {
  champions: 'Champions!',
  promoted: 'Promoted!',
  relegated: 'Relegated',
  stayed: 'Season over',
};

export function SeasonEnd({ g, update, blocked }: ScreenProps & { blocked: boolean }) {
  const s = g.lastSeasonSummary;
  const cupNotes = cupSeasonNotes(g);
  const club = playerClub(g);
  if (!s) return null;
  return (
    <div className="stack">
      <Card className={`season-end ${s.outcome}`} style={{ background: 'var(--kit1)', color: 'var(--kit1-text)' }}>
        <div className="season-end-title">{OUTCOME_TEXT[s.outcome]}</div>
        <div className="season-end-sub">
          {club.name} finished {ordinal(s.position)} in the {s.groupName}.
        </div>
        <div className="season-end-sub">
          Board target: {s.objective}. {s.objectiveMet ? 'Target met.' : 'Target missed.'}
        </div>
      </Card>
      {s.playoffNotes.length > 0 && (
        <Card title="Playoffs">
          <ul className="plain-list">
            {s.playoffNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </Card>
      )}
      {cupNotes.length > 0 && (
        <Card title="Cups">
          <ul className="plain-list">
            {cupNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Ups and downs across the nation">
        <ul className="plain-list small">
          {s.movements.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      </Card>
      {!blocked && (
        <button
          className="btn primary big continue"
          onClick={() => {
            beginNextSeason(g);
            update();
          }}
        >
          Start season {g.season + 1}/{String(g.season + 2).slice(2)} ▸
        </button>
      )}
    </div>
  );
}
