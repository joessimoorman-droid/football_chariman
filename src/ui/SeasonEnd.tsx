import { beginNextSeason, ordinal, playerClub } from '../game/engine';
import { cupSeasonNotes } from '../game/cups';
import { offseasonWeeksLeft } from '../game/offseason';
import { playoffNotesFor } from '../game/playoffs';
import { Card } from './common';
import type { ScreenProps } from './GameShell';
import { SeasonUnlocks } from './Unlocks';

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
  const pending = !!s.playoffPending;
  const settled = !g.playoffs || g.playoffs.settled;
  const playoffNotes = s.playoffNotes.length ? s.playoffNotes : playoffNotesFor(g, s.tier);
  const weeksLeft = offseasonWeeksLeft(g);
  return (
    <div className="stack">
      <Card className={`season-end ${s.outcome}`} style={{ background: 'var(--kit1)', color: 'var(--kit1-text)' }}>
        <div className="season-end-title">{pending ? 'Into the playoffs' : OUTCOME_TEXT[s.outcome]}</div>
        <div className="season-end-sub">
          {club.name} finished {ordinal(s.position)} in the {s.groupName}.
        </div>
        <div className="season-end-sub">
          Board target: {s.objective}. {pending ? 'The playoffs will decide.' : s.objectiveMet ? 'Target met.' : 'Target missed.'}
        </div>
      </Card>
      <SeasonUnlocks g={g} />
      {playoffNotes.length > 0 && (
        <Card title={settled ? 'Playoffs' : 'Playoffs so far'}>
          <ul className="plain-list">
            {playoffNotes.map((n, i) => (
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
        {settled ? (
          <ul className="plain-list small">
            {s.movements.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        ) : (
          <div className="muted small">Known once the playoffs are over.</div>
        )}
      </Card>
      {weeksLeft > 0 && (
        <div className="muted small">
          {weeksLeft} off-season week{weeksLeft === 1 ? '' : 's'} to go before pre-season. Scouting and building work carry on week by week; no wages are paid.
          {!blocked && ' Starting the new season now plays them out in the background.'}
        </div>
      )}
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
