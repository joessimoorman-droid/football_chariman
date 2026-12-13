import { useState } from 'react';
import {
  boardMood, nextPlayerFixture, objectiveLabel, ordinal, playerClub, playerFixtureThisWeek, playerGroup, playWeek, refuseResignation, resign,
  type WeekReport,
} from '../../game/engine';
import { computeTable } from '../../game/league';
import type { Fixture } from '../../game/types';
import { Bar, Badge, Card, textOn } from '../common';
import type { ScreenProps, Tab } from '../GameShell';
import { MatchFlow } from '../match/MatchFlow';
import { ResultsList } from '../match/ResultsList';
import { SeasonEnd } from '../SeasonEnd';
import { Sheet } from '../common';

export function HomeScreen({ g, update, goTo }: ScreenProps & { goTo: (t: Tab) => void }) {
  const [flow, setFlow] = useState<Fixture | null>(null);
  const [quietWeek, setQuietWeek] = useState<WeekReport | null>(null);
  const club = playerClub(g);
  const group = playerGroup(g);
  const table = computeTable(group);
  const pos = table.findIndex((r) => r.clubId === club.id) + 1;
  const next = g.phase === 'season' ? nextPlayerFixture(g) : undefined;
  const thisWeek = g.phase === 'season' ? playerFixtureThisWeek(g) : undefined;
  const preseason = g.week < 2;

  const onContinue = () => {
    if (g.phase === 'seasonEnd') return;
    if (thisWeek) {
      setFlow(thisWeek);
      return;
    }
    const report = playWeek(g);
    update();
    setQuietWeek(report);
  };

  const opponentId = next ? (next.home === club.id ? next.away : next.home) : undefined;
  const opp = opponentId !== undefined ? g.clubs[opponentId] : undefined;
  const oppPos = opponentId !== undefined ? table.findIndex((r) => r.clubId === opponentId) + 1 : 0;
  const mood = boardMood(g);

  return (
    <div className="stack">
      {g.phase === 'seasonEnd' && <SeasonEnd g={g} update={update} />}

      {g.phase === 'season' && next && opp && (
        <Card className="next-match" style={{ background: 'var(--kit1)', color: 'var(--kit1-text)' }}>
          <div className="next-label">{next.week === g.week ? 'This week' : `Week ${next.week + 1}`} · {group.name}</div>
          <div className="next-teams">
            <div className="next-team">
              <Badge badge={g.clubs[next.home].badge} kit={g.clubs[next.home].kit} size={56} />
              <div className="next-name">{g.clubs[next.home].shortName}</div>
            </div>
            <div className="next-vs">v</div>
            <div className="next-team">
              <Badge badge={g.clubs[next.away].badge} kit={g.clubs[next.away].kit} size={56} />
              <div className="next-name">{g.clubs[next.away].shortName}</div>
            </div>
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

      {g.phase === 'season' && !g.resignRequest && (
        <button className="btn primary big continue" onClick={onContinue}>
          {thisWeek ? 'Continue to match ▸' : preseason ? 'Continue pre-season ▸' : 'Continue to next week ▸'}
        </button>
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
      </Card>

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

      {flow && (
        <MatchFlow
          g={g}
          fixture={flow}
          onDone={() => {
            setFlow(null);
            update();
          }}
          update={update}
        />
      )}

      {quietWeek && (
        <Sheet title={quietWeek.groupResults.length ? `Week ${g.week} results` : `Week ${g.week}`} onClose={() => setQuietWeek(null)}>
          {quietWeek.groupResults.length === 0 ? (
            <p className="muted">{g.week <= 2 ? 'Pre-season training. The players are getting fit for the league.' : 'No league match for your club this week.'}</p>
          ) : (
            <>
              <p className="muted">No match for {club.shortName} this week. Around the league:</p>
              <ResultsList g={g} results={quietWeek.groupResults} />
            </>
          )}
          <button className="btn primary big" onClick={() => setQuietWeek(null)} style={{ background: 'var(--kit1)', color: textOn(club.kit.primary) }}>
            OK
          </button>
        </Sheet>
      )}
    </div>
  );
}
