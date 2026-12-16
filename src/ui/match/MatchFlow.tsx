import { useEffect, useMemo, useState } from 'react';
import { playWeek, type WeekReport } from '../../game/engine';
import { anyClub, anyPlayer, anySide } from '../../game/cups';
import { strength } from '../../game/match';
import { initials, shortPlayerName } from '../../game/players';
import type { GameState, LineupEntry, MatchEvent, MatchResult, Player, StrengthBreakdown } from '../../game/types';
import { Avatar, Badge, MatchRatingPill, RatingPill, textOn } from '../common';
import { ResultsList } from './ResultsList';
import { playingClubId } from '../../game/loanOut';
import { matchKits } from '../../game/worldgen';
import { Jersey } from '../Jersey';

type Stage = 'pre' | 'live' | 'post' | 'others';

const EVENT_ICON: Record<MatchEvent['type'], string> = {
  goal: '⚽',
  disallowed: '🚫',
  yellow: '🟨',
  red: '🟥',
  sub: '🔁',
  injury: '✚',
  chance: '•',
  keeper: '🧤',
};

/** A cup tie: played midweek on its own, before the weekend's league round. */
export interface CupFlow {
  label: string;
  neutral: boolean;
  play: () => WeekReport;
  /** Aggregate score or penalties once the tie is decided. */
  note: () => string | undefined;
}

export function MatchFlow({
  g,
  fixture,
  onDone,
  onBack,
  cup,
}: {
  g: GameState;
  fixture: { home: number; away: number };
  onDone: () => void;
  /** Leave before kick-off: nothing has been played yet. */
  onBack?: () => void;
  update: () => void;
  cup?: CupFlow;
}) {
  const [stage, setStage] = useState<Stage>('pre');
  const [report, setReport] = useState<WeekReport | null>(null);
  const home = anyClub(g, fixture.home);
  const away = anyClub(g, fixture.away);

  // Lineups and strength as the managers see them before kick-off.
  const pre = useMemo(() => {
    const hs = anySide(g, home.id);
    const as = anySide(g, away.id);
    const players: Record<number, Player> = {};
    for (const p of [...hs.squad, ...as.squad]) players[p.id] = p;
    return {
      home: hs.lineup.starters,
      away: as.lineup.starters,
      hs: strength(hs, players, !cup?.neutral),
      as: strength(as, players, false),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kickOff = (watch: boolean) => {
    const r = cup ? cup.play() : playWeek(g);
    setReport(r);
    setStage(watch ? 'live' : 'post');
  };

  const match = report?.playerMatch ?? null;

  return (
    <div className="matchday">
      {stage === 'pre' && (
        <div className="stack">
          {onBack && (
            <button className="btn ghost small match-back" onClick={onBack}>
              ◂ Back
            </button>
          )}
          {cup && <div className="cup-banner">{cup.label}{cup.neutral ? ' · neutral ground' : ''}</div>}
          <Scoreboard g={g} homeId={home.id} awayId={away.id} label="Kick-off" />
          <StrengthCompare h={pre.hs} a={pre.as} />
          <div className="lineups">
            <LineupColumn g={g} entries={pre.home} kitClub={home.id} />
            <LineupColumn g={g} entries={pre.away} kitClub={away.id} />
          </div>
          <div className="match-actions sticky">
            <button className="btn primary big" onClick={() => kickOff(true)}>
              ▶ Play
            </button>
            <button className="btn big" onClick={() => kickOff(false)}>
              Skip to result
            </button>
          </div>
        </div>
      )}

      {stage === 'live' && match && <LiveMatch g={g} match={match} onFinish={() => setStage('post')} />}

      {stage === 'post' && match && (
        <div className="stack">
          <Scoreboard g={g} homeId={home.id} awayId={away.id} homeGoals={match.homeGoals} awayGoals={match.awayGoals} label="Full time" />
          {cup?.note() && <div className="cup-banner">{cup.note()}</div>}
          <EventList g={g} homeId={home.id} awayId={away.id} events={match.events.filter((e) => e.type === 'goal' || e.type === 'red')} />
          <ManOfTheMatch g={g} match={match} />
          <div className="lineups">
            <LineupColumn g={g} entries={match.homeLineup} kitClub={home.id} match={match} />
            <LineupColumn g={g} entries={match.awayLineup} kitClub={away.id} match={match} />
          </div>
          <div className="muted small center">Attendance {match.attendance.toLocaleString()}</div>
          <button className="btn primary big" onClick={() => setStage('others')}>
            Other results ▸
          </button>
        </div>
      )}

      {stage === 'others' && report && (
        <div className="stack">
          <h2>{cup ? 'Around the cup' : 'Around the league'}</h2>
          <ResultsList g={g} results={report.groupResults} />
          <button className="btn primary big" onClick={onDone}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}

function Scoreboard({ g, homeId, awayId, homeGoals, awayGoals, label }: { g: GameState; homeId: number; awayId: number; homeGoals?: number; awayGoals?: number; label: string }) {
  const h = anyClub(g, homeId);
  const a = anyClub(g, awayId);
  const [hk, ak] = matchKits(h, a);
  return (
    <div className="scoreboard">
      <div className="sb-team" style={{ background: hk.primary, color: textOn(hk.primary) }}>
        <div className="row" style={{ gap: 4, alignItems: 'center' }}>
          <Badge badge={h.badge} kit={h.kit} size={48} />
          <Jersey kit={hk} size={36} title={`${h.shortName} kit`} />
        </div>
        <div className="sb-name">{h.shortName}</div>
      </div>
      <div className="sb-mid">
        <div className="sb-score">{homeGoals === undefined ? 'v' : `${homeGoals} - ${awayGoals}`}</div>
        <div className="sb-label">{label}</div>
      </div>
      <div className="sb-team" style={{ background: ak.primary, color: textOn(ak.primary) }}>
        <div className="row" style={{ gap: 4, alignItems: 'center' }}>
          <Jersey kit={ak} size={36} title={`${a.shortName} kit`} />
          <Badge badge={a.badge} kit={a.kit} size={48} />
        </div>
        <div className="sb-name">{a.shortName}</div>
      </div>
    </div>
  );
}

function StrengthCompare({ h, a }: { h: StrengthBreakdown; a: StrengthBreakdown }) {
  const rows: [string, number, number][] = [
    ['Team rating', h.rating, a.rating],
    ['Chemistry', h.chemistry, a.chemistry],
    ['Manager', h.manager, a.manager],
    ['Morale & home', h.moraleHome, a.moraleHome],
  ];
  return (
    <div className="card compare">
      {rows.map(([label, x, y]) => (
        <div key={label} className="compare-row">
          <span className={`cmp-val ${x > y + 1 ? 'better' : ''}`}>{Math.round(x)}</span>
          <div className="cmp-bars">
            <div className="cmp-label">{label}</div>
            <div className="cmp-track">
              <div className="cmp-left" style={{ width: `${(x / (x + y)) * 100}%` }} />
            </div>
          </div>
          <span className={`cmp-val ${y > x + 1 ? 'better' : ''}`}>{Math.round(y)}</span>
        </div>
      ))}
    </div>
  );
}

function LineupColumn({ g, entries, kitClub, match }: { g: GameState; entries: LineupEntry[]; kitClub: number; match?: MatchResult }) {
  const kit = anyClub(g, kitClub).kit;
  return (
    <div className="lineup-col">
      {entries.map((e) => {
        const p = anyPlayer(g, e.playerId);
        if (!p) return null;
        const ev = match?.events.filter((x) => x.playerId === e.playerId || x.assistId === e.playerId || x.otherPlayerId === e.playerId) ?? [];
        const goals = ev.filter((x) => x.type === 'goal' && x.playerId === e.playerId).length;
        const sub = ev.some((x) => x.type === 'sub' && x.otherPlayerId === e.playerId);
        return (
          <div key={e.playerId} className={`lu-row ${sub ? 'sub' : ''}`}>
            <Avatar text={initials(p)} kit={kit} size={28} />
            <div className="lu-name">
              <div>{shortPlayerName(p)}</div>
              <div className="lu-pos">
                {e.slot}
                {sub && ' · sub'}
                {goals > 0 && ` ${'⚽'.repeat(goals)}`}
                {ev.some((x) => x.type === 'yellow' && x.playerId === e.playerId) && ' 🟨'}
                {ev.some((x) => x.type === 'red' && x.playerId === e.playerId) && ' 🟥'}
                {ev.some((x) => x.type === 'injury' && x.playerId === e.playerId) && ' ✚'}
              </div>
            </div>
            {e.rating !== undefined ? <MatchRatingPill value={e.rating} /> : <RatingPill value={p.rating} />}
          </div>
        );
      })}
    </div>
  );
}

function ManOfTheMatch({ g, match }: { g: GameState; match: MatchResult }) {
  const all = [...match.homeLineup, ...match.awayLineup];
  const best = all.reduce((b, e) => ((e.rating ?? 0) > (b.rating ?? 0) ? e : b), all[0]);
  if (!best) return null;
  const p = anyPlayer(g, best.playerId);
  if (!p) return null;
  const club = anyClub(g, playingClubId(p)) ?? anyClub(g, p.clubId);
  return (
    <div className="card motm">
      <Avatar text={initials(p)} kit={club.kit} size={44} />
      <div>
        <div className="muted small">Player of the match</div>
        <div className="motm-name">
          {p.firstName} {p.lastName}
        </div>
        <div className="muted small">{club.shortName}</div>
      </div>
      <MatchRatingPill value={best.rating ?? 6} />
    </div>
  );
}

function EventList({ g, events, homeId, awayId }: { g: GameState; events: MatchEvent[]; homeId: number; awayId: number }) {
  if (events.length === 0) return null;
  return (
    <div className="events">
      {events.map((e, i) => (
        <div key={i} className={`event ${e.side} ${e.type}`}>
          <span className="ev-min">{e.minute}'</span>
          <span className="ev-icon">{EVENT_ICON[e.type]}</span>
          <span className="ev-text">{e.text}</span>
          {e.type === 'goal' && <span className="ev-club">{anyClub(g, e.side === 'home' ? homeId : awayId)?.shortName}</span>}
        </div>
      ))}
    </div>
  );
}

function LiveMatch({ g, match, onFinish }: { g: GameState; match: MatchResult; onFinish: () => void }) {
  const [clock, setClock] = useState(0);
  const [speed, setSpeed] = useState(1);
  const end = 94;
  const done = clock >= end;

  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setClock((c) => Math.min(end, c + 1)), 220 / speed);
    return () => clearTimeout(t);
  }, [clock, speed, done]);

  // Events are stamped with minutes up to 90; stoppage time plays as 90+.
  const shown = match.events.filter((e) => e.minute <= Math.min(clock, 90) && e.type !== 'chance');
  const hg = shown.filter((e) => e.type === 'goal' && e.side === 'home').length;
  const ag = shown.filter((e) => e.type === 'goal' && e.side === 'away').length;
  const clockText = done ? 'Full time' : clock === 45 ? 'Half time' : clock > 90 ? `90+${clock - 90}'` : `${clock}'`;
  const last = shown[shown.length - 1];

  return (
    <div className="stack">
      <Scoreboard g={g} homeId={match.home} awayId={match.away} homeGoals={hg} awayGoals={ag} label={clockText} />
      <div className="clock-track">
        <div style={{ width: `${(clock / end) * 100}%` }} />
      </div>
      {last && last.type === 'goal' && clock - last.minute < 4 && <div className={`goal-flash ${last.side}`}>GOAL!</div>}
      <div className="events live">
        {[...shown].reverse().map((e, i) => (
          <div key={i} className={`event ${e.side} ${e.type}`}>
            <span className="ev-min">{e.minute}'</span>
            <span className="ev-icon">{EVENT_ICON[e.type]}</span>
            <span className="ev-text">{e.text}</span>
          </div>
        ))}
        {shown.length === 0 && <div className="muted center">Kick-off! Waiting for the first moment…</div>}
      </div>
      <div className="match-actions sticky">
        {done ? (
          <button className="btn primary big" onClick={onFinish}>
            Player ratings ▸
          </button>
        ) : (
          <>
            <button className="btn big" onClick={() => setSpeed(speed === 1 ? 3 : speed === 3 ? 8 : 1)}>
              Speed {speed}×
            </button>
            <button className="btn big" onClick={() => setClock(end)}>
              Skip to result
            </button>
          </>
        )}
      </div>
    </div>
  );
}

