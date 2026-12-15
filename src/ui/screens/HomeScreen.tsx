import { useEffect, useState } from 'react';
import {
  boardMood, nextPlayerFixture, objectiveLabel, offseasonMatchesLeft, offseasonMatchNow, ordinal, playerClub, playerFixtureThisWeek, playerGroup, playMidweek,
  playOffseasonMatch, playOffseasonWeek, playWeek, refuseResignation, resign, type WeekReport,
} from '../../game/engine';
import {
  anyClub, continentalMatchesFor, countryName, cupMatchesFor, cupMatchThisWeek, cupStatus, isForeign, nationOf, nextCupMatch,
  type CupMatch,
} from '../../game/cups';
import { OFFSEASON_WEEKS, offseasonOver, offWeek } from '../../game/offseason';
import { playoffMatchesFor } from '../../game/playoffs';
import { Flag } from '../Flag';
import { computeTable } from '../../game/league';
import type { Fixture } from '../../game/types';
import { Bar, Badge, Card, textOn } from '../common';
import type { ScreenProps, Tab } from '../GameShell';
import { MatchFlow } from '../match/MatchFlow';
import { ResultsList } from '../match/ResultsList';
import { SeasonEnd } from '../SeasonEnd';
import { GameVersion } from '../GameVersion';
import { OverdraftNotice } from '../OverdraftNotice';
import { Sheet } from '../common';
import { windowStatus } from '../../game/transfers';
import type { GameState } from '../../game/types';
import { PRESEASON_WEEKS } from '../../game/league';
import { ActiveEffects, EventCard } from './EventCard';
import { deadlineDayActive, deadlineDayDue, lastWindowWeek } from '../../game/deadline';
import { DeadlineCard, DeadlinePrompt } from '../sim/Deadline';
import { ClubLink } from '../pages/PlayerHistory';
import { QuickSim } from '../sim/QuickSim';

export function HomeScreen({ g, update, goTo, onBusy }: ScreenProps & { goTo: (t: Tab) => void; onBusy?: (busy: boolean) => void }) {
  const [flow, setFlow] = useState<Fixture | null>(null);
  const [cupFlow, setCupFlow] = useState<CupMatch | null>(null);
  const [quietWeek, setQuietWeek] = useState<(WeekReport & { offseason: boolean }) | null>(null);
  const [sim, setSim] = useState(false);
  const [deadlineAsk, setDeadlineAsk] = useState(false);
  // Pop-ups wait while a match is on screen.
  const matchOpen = !!flow || !!cupFlow;
  useEffect(() => {
    onBusy?.(matchOpen);
    return () => onBusy?.(false);
  }, [matchOpen, onBusy]);
  const deadline = deadlineDayActive(g);
  const club = playerClub(g);
  const group = playerGroup(g);
  const table = computeTable(group);
  const pos = table.findIndex((r) => r.clubId === club.id) + 1;
  const next = g.phase === 'season' ? nextPlayerFixture(g) : undefined;
  const thisWeek = g.phase === 'season' ? playerFixtureThisWeek(g) : undefined;
  const preseason = g.week < 2;
  const cupNow = g.phase === 'season' ? cupMatchThisWeek(g) : undefined;
  const cupNext = g.phase === 'season' ? nextCupMatch(g) : undefined;
  const offNow = offseasonMatchNow(g);
  const offseason = g.phase === 'seasonEnd';

  const onContinue = () => {
    if (deadline) return;
    if (offseason) {
      if (offNow) setCupFlow(offNow);
      else if (!offseasonOver(g)) {
        const report = playOffseasonWeek(g);
        update();
        setQuietWeek({ ...report, offseason: true });
      }
      return;
    }
    if (deadlineDayDue(g)) {
      setDeadlineAsk(true);
      return;
    }
    if (cupNow) {
      setCupFlow(cupNow);
      return;
    }
    if (thisWeek) {
      setFlow(thisWeek);
      return;
    }
    const report = playWeek(g);
    update();
    setQuietWeek({ ...report, offseason: false });
  };

  const opponentId = next ? (next.home === club.id ? next.away : next.home) : undefined;
  const opp = opponentId !== undefined ? g.clubs[opponentId] : undefined;
  const oppPos = opponentId !== undefined ? table.findIndex((r) => r.clubId === opponentId) + 1 : 0;
  const mood = boardMood(g);

  return (
    <div className="stack home-grid">
      <div className="home-main">
        {club.finances.balance < 0 && <OverdraftNotice g={g} onFix={() => goTo('finances')} />}
        {offNow && <CupMatchCard g={g} m={offNow} />}
        {offseason && !offseasonOver(g) && !g.resignRequest && !g.events?.pending && (
          <div className="continue-row">
            <button className="btn primary big continue" onClick={() => onContinue()}>
              {offNow ? `Continue to ${offNow.competition === 'playoff' ? 'playoff' : 'continental'} match ▸` : 'Continue to next week ▸'}
            </button>
            <button className="btn big quick-sim-btn" onClick={() => setSim(true)} title="Play week after week until something needs you">
              Quick sim ▸▸
            </button>
          </div>
        )}
        {offseason && <SeasonEnd g={g} update={update} blocked={offseasonMatchesLeft(g)} />}

        {cupNow && <CupMatchCard g={g} m={cupNow} />}

        {g.phase === 'season' && !cupNow && next && opp && (
          <Card className="next-match" style={{ background: 'var(--kit1)', color: 'var(--kit1-text)' }}>
            <div className="next-label">{next.week === g.week ? 'This week' : `Week ${next.week + 1}`} · {group.name}</div>
            <div className="next-teams">
              <ClubLink g={g} id={next.home} className="next-team">
                <Badge badge={g.clubs[next.home].badge} kit={g.clubs[next.home].kit} size={56} />
                <div className="next-name">{g.clubs[next.home].shortName}</div>
              </ClubLink>
              <div className="next-vs">v</div>
              <ClubLink g={g} id={next.away} className="next-team">
                <Badge badge={g.clubs[next.away].badge} kit={g.clubs[next.away].kit} size={56} />
                <div className="next-name">{g.clubs[next.away].shortName}</div>
              </ClubLink>
            </div>
            <div className="next-meta">
              {next.home === club.id ? 'Home' : 'Away'} · {opp.shortName} are {oppPos > 0 && table[oppPos - 1].played > 0 ? ordinal(oppPos) : 'unranked yet'}
            </div>
          </Card>
        )}

        {g.resignRequest && (
          <Card style={{ borderLeft: '6px solid var(--bad)' }}>
            <b>The board asks you to resign</b>
            <div className="muted small">Board trust is {g.boardTrust} and fan mood is {Math.round(club.fanMood)}. Step down now, or refuse and fight on. If things don't improve they will ask again.</div>
            <div className="row-actions">
              <button
                className="btn small primary"
                onClick={() => {
                  refuseResignation(g);
                  update();
                }}
              >
                Refuse
              </button>
              <button
                className="btn small danger"
                onClick={() => {
                  resign(g);
                  update();
                }}
              >
                Resign
              </button>
            </div>
          </Card>
        )}

        {!g.resignRequest && <EventCard g={g} update={update} />}

        <DeadlineCard g={g} update={update} goTo={goTo} />

        {g.phase === 'season' && !deadline && lastWindowWeek(g) && (
          <Card onClick={() => goTo('transfers')} style={{ borderLeft: '6px solid var(--warn)' }}>
            <b>⏰ Last week of the transfer window</b>
            <div className="muted small">
              {deadlineDayDue(g) ? 'Deadline day is at the end of this week. You choose whether to take part when you continue.' : 'The window shuts when this week is played.'}
            </div>
          </Card>
        )}

        {g.phase === 'season' && !g.resignRequest && !g.events?.pending && !deadline && (
          <div className="continue-row">
            <button className="btn primary big continue" onClick={() => onContinue()}>
              {cupNow ? 'Continue to cup match ▸' : thisWeek ? 'Continue to match ▸' : preseason ? 'Continue pre-season ▸' : 'Continue to next week ▸'}
            </button>
            <button
              className="btn big quick-sim-btn"
              onClick={() => setSim(true)}
              title="Play week after week until something needs you"
            >
              Quick sim ▸▸
            </button>
          </div>
        )}

        <SeasonProgress g={g} onWindow={() => goTo('transfers')} />

        {g.phase === 'season' && g.cup && (
          <Card onClick={() => goTo('league')} className="cups-card">
            <b>Cups</b>
            {g.cup && (
              <div className="small">
                <span className="muted">{g.cup.name}:</span> {cupStatus(g, 'cup')}
              </div>
            )}
            {cupNext && cupNext !== cupNow && cupNext.week > g.week && (
              <div className="small" style={{ marginTop: 4, fontWeight: 700 }}>
                Next: {cupNext.round}, {cupNext.when.toLowerCase()}, {cupNext.neutral ? 'neutral ground' : cupNext.home === club.id ? 'home' : 'away'} v{' '}
                {anyClub(g, cupNext.home === club.id ? cupNext.away : cupNext.home).shortName}
              </div>
            )}
          </Card>
        )}

        {g.managers[club.managerId].name.endsWith('(caretaker)') && (
          <Card onClick={() => goTo('club')} style={{ borderLeft: '6px solid var(--bad)' }}>
            <b>A caretaker is in charge</b>
            <div className="muted small">Appoint a new manager under Club → People.</div>
          </Card>
        )}

        {g.sponsorOffers.length > 0 && (
          <Card onClick={() => goTo('club')} style={{ borderLeft: '6px solid var(--good)' }}>
            <b>Sponsor offers waiting</b>
            <div className="muted small">{new Set(g.sponsorOffers.map((o) => o.slot)).size} slots have offers. Sign them under Club → Sponsors.</div>
          </Card>
        )}

        {g.incomingBids.length > 0 && (
          <Card onClick={() => goTo('transfers')} style={{ borderLeft: '6px solid var(--warn)' }}>
            <b>
              {g.incomingBids.length} bid{g.incomingBids.length > 1 ? 's' : ''} for your players
            </b>
            <div className="muted small">Tap to answer in Transfers before they expire.</div>
          </Card>
        )}

        <div className="grid-2">
          <Card onClick={() => goTo('league')}>
            <div className="big-number">{table[pos - 1]?.played ? ordinal(pos) : '–'}</div>
            <div className="muted">in the {group.name}</div>
          </Card>
          <Card>
            <div className="muted small">Board target</div>
            <div className="objective">{objectiveLabel(g, g.objective)}</div>
          </Card>
      </div>

      <Card>
        <div className="meter-row">
          <span>Board trust</span>
          <Bar value={g.boardTrust} />
        </div>
        <div className="meter-row">
          <span>Fan mood</span>
          <Bar value={club.fanMood} />
        </div>
        <div className="muted small">{mood}</div>
        <ActiveEffects g={g} />
      </Card>

      </div>

      <div className="home-side">
        <h2 className="section-title">News</h2>
        {g.news.slice(0, 15).map((n) => (
          <div key={n.id} className={`news ${n.tone}`}>
            <div className="news-title">{n.title}</div>
            <div className="news-body">{n.body}</div>
            <div className="news-when">
              Week {n.week + 1}, {n.season}/{String(n.season + 1).slice(2)}
            </div>
          </div>
        ))}
      </div>

      {flow && (
        <MatchFlow
          g={g}
          fixture={flow}
          onDone={() => {
            setFlow(null);
            update();
          }}
          onBack={() => setFlow(null)}
          update={update}
        />
      )}

      {cupFlow && (
        <MatchFlow
          g={g}
          fixture={cupFlow}
          cup={{
            label: cupFlow.label,
            neutral: cupFlow.neutral,
            play: () => (cupFlow.competition === 'cup' ? playMidweek(g) : playOffseasonMatch(g)),
            note: () =>
              (cupFlow.competition === 'continental' ? continentalMatchesFor(g) : cupFlow.competition === 'playoff' ? playoffMatchesFor(g) : cupMatchesFor(g)).find(
                (m) => m.week === cupFlow.week && m.home === cupFlow.home && m.played,
              )?.note,
          }}
          onDone={() => {
            setCupFlow(null);
            update();
          }}
          onBack={() => setCupFlow(null)}
          update={update}
        />
      )}

      {quietWeek && (
        <Sheet title={quietWeek.groupResults.length ? `Week ${g.week} results` : `Week ${g.week}`} onClose={() => setQuietWeek(null)}>
          {quietWeek.groupResults.length === 0 ? (
            <p className="muted">
              {quietWeek.offseason
                ? 'Off-season. No match for your club this week, but scouting and building work carry on.'
                : g.week <= 2
                  ? 'Pre-season training. The players are getting fit for the league.'
                  : 'No league match for your club this week.'}
            </p>
          ) : (
            <>
              <p className="muted">No match for {club.shortName} this week. {quietWeek.offseason ? 'In the playoffs and the continental cup:' : 'Around the league:'}</p>
              <ResultsList g={g} results={quietWeek.groupResults} />
            </>
          )}
          <button className="btn primary big" onClick={() => setQuietWeek(null)} style={{ background: 'var(--kit1)', color: textOn(club.kit.primary) }}>
            OK
          </button>
        </Sheet>
      )}
      {sim && <QuickSim g={g} update={update} onClose={() => setSim(false)} />}
      {deadlineAsk && (
        <DeadlinePrompt
          g={g}
          update={update}
          onClose={(choice) => {
            setDeadlineAsk(false);
            // Skipping deadline day carries straight on to what Continue was going to do.
            if (choice === 'skip') onContinue();
          }}
        />
      )}
      <GameVersion />
    </div>
  );
}

function SeasonProgress({ g, onWindow }: { g: GameState; onWindow: () => void }) {
  const club = playerClub(g);
  const ours = playerGroup(g).fixtures.filter((f) => f.home === club.id || f.away === club.id);
  const played = ours.filter((f) => f.played).length;
  const ended = g.phase === 'seasonEnd';
  const total = g.seasonWeeks || 1;
  const off = Math.min(offWeek(g), OFFSEASON_WEEKS);
  const pct = ended ? (off / OFFSEASON_WEEKS) * 100 : (g.week / total) * 100;
  const w = windowStatus(g);
  const label = ended
    ? off >= OFFSEASON_WEEKS
      ? 'The off-season is over'
      : `Off-season, week ${off + 1} of ${OFFSEASON_WEEKS}`
    : g.week < PRESEASON_WEEKS
      ? `Pre-season, week ${g.week + 1} of ${total}`
      : `Week ${g.week + 1} of ${total}`;
  return (
    <Card onClick={onWindow}>
      <div className="row-between">
        <b>{label}</b>
        <span className={`window-badge ${w.open ? 'open' : 'closed'}`}>{w.open ? 'Window open' : 'Window closed'}</span>
      </div>
      <div className="season-track" aria-label={`${Math.round(pct)}% of the season played`}>
        {!ended && w.ranges.map(([a, b]) => (
          <div key={a} className="window" style={{ left: `${(a / total) * 100}%`, width: `${((b - a) / total) * 100}%` }} />
        ))}
        <div className="done" style={{ width: `${pct}%` }} />
      </div>
      <div className="muted small">
        {played} of {ours.length} league matches played · <span className="legend-dot" />
        transfer windows
      </div>
      <div className="small" style={{ marginTop: 4, fontWeight: 700 }}>
        {w.detail}
      </div>
    </Card>
  );
}

function CupMatchCard({ g, m }: { g: GameState; m: CupMatch }) {
  const club = playerClub(g);
  const oppId = m.home === club.id ? m.away : m.home;
  const opp = anyClub(g, oppId);
  return (
    <Card className="next-match cup-match" style={{ background: 'var(--kit1)', color: 'var(--kit1-text)' }}>
      <div className="next-label">{m.competition === 'cup' ? 'This week · midweek cup tie' : m.competition === 'playoff' ? m.when : `Off-season · ${m.when}`}</div>
      <div className="next-comp">{m.label}</div>
      <div className="next-teams">
        <ClubLink g={g} id={m.home} className="next-team">
          <Badge badge={anyClub(g, m.home).badge} kit={anyClub(g, m.home).kit} size={56} />
          <div className="next-name">{anyClub(g, m.home).shortName}</div>
        </ClubLink>
        <div className="next-vs">v</div>
        <ClubLink g={g} id={m.away} className="next-team">
          <Badge badge={anyClub(g, m.away).badge} kit={anyClub(g, m.away).kit} size={56} />
          <div className="next-name">{anyClub(g, m.away).shortName}</div>
        </ClubLink>
      </div>
      <div className="next-meta">
        {m.neutral ? 'Neutral ground' : m.home === club.id ? 'Home' : 'Away'}
        {isForeign(g, oppId) ? (
          <>
            {' · '}
            {opp.shortName} are from {countryName(nationOf(g, oppId))} <Flag nation={nationOf(g, oppId)} width={18} />
          </>
        ) : g.groups.some((x) => x.clubIds.includes(oppId)) ? (
          ` · ${opp.shortName} play in the ${g.groups.find((x) => x.clubIds.includes(oppId))!.name}`
        ) : null}
      </div>
    </Card>
  );
}
