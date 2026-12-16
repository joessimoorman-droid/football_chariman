import { useState } from 'react';
import { clubNames, playerClub, playerGroup } from '../../game/engine';
import { computeTable, tierRule, zoneFor, type Zone } from '../../game/league';
import { Badge } from '../common';
import { useIsDesktop } from '../useIsDesktop';
import { openClub } from '../pages/pages';
import { anyClub, continentalMatchesFor, cupMatchesFor } from '../../game/cups';
import { ContinentalView, DomesticCupView } from './CupsView';
import type { ScreenProps } from '../GameShell';
import { CareerReport } from '../CareerReport';
import { AchievementsButton } from '../Achievements';

const ZONE_LABEL: Record<Exclude<Zone, null>, string> = {
  champion: 'Champions',
  promotion: 'Promotion',
  playoff: 'Promotion playoff',
  vsUpper: 'Playoff v the tier above',
  defend: 'Playoff v the tier below',
  relegation: 'Relegation',
};

export function LeagueScreen({ g }: ScreenProps) {
  const club = playerClub(g);
  const own = playerGroup(g);
  const [groupId, setGroupId] = useState(own.id);
  const [view, setView] = useState<'table' | 'fixtures'>('table');
  const [comp, setComp] = useState<Competition>('league');
  const desktop = useIsDesktop();
  const showTable = desktop || view === 'table';
  const showFixtures = desktop || view === 'fixtures';
  const group = g.groups.find((x) => x.id === groupId) ?? own;
  const table = computeTable(group, clubNames(g));
  const rule = tierRule(g.nation, group.tier);
  const zones = new Set<Zone>();

  // League fixtures and cup ties together, cup ties first in a shared week (they are played midweek).
  const fixtures = [
    ...own.fixtures
      .filter((f) => f.home === club.id || f.away === club.id)
      .map((f) => ({ key: `l${f.id}`, week: f.week, home: f.home, away: f.away, played: f.played, homeGoals: f.homeGoals, awayGoals: f.awayGoals, tag: '', title: '', neutral: false, at: `W${f.week + 1}` })),
    ...cupMatchesFor(g).map((m, i) => ({ key: `c${i}`, week: m.week, home: m.home, away: m.away, played: m.played, homeGoals: m.homeGoals, awayGoals: m.awayGoals, tag: m.short, title: m.label, neutral: m.neutral, at: `W${m.week + 1}` })),
    // The continental cup follows the season: its matchdays come after the last league week.
    ...(g.continental?.season === g.season ? continentalMatchesFor(g) : []).map((m, i) => ({
      key: `cc${i}`, week: 1000 + m.week, home: m.home, away: m.away, played: m.played, homeGoals: m.homeGoals, awayGoals: m.awayGoals, tag: m.short, title: m.label, neutral: m.neutral, at: `M${m.week + 1}`,
    })),
  ].sort((a, b) => a.week - b.week || (a.tag ? -1 : 1));

  if (comp !== 'league') {
    return (
      <div className="stack">
        <CompetitionSwitch comp={comp} onChange={setComp} />
        {comp === 'cup' ? (
          <DomesticCupView g={g} />
        ) : comp === 'continental' ? (
          <ContinentalView g={g} />
        ) : (
          <>
            <AchievementsButton difficulty={g.difficulty} className="btn" />
            <div className="desk-grid">
              <CareerReport g={g} />
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="stack">
      <CompetitionSwitch comp={comp} onChange={setComp} />
      <div className="segmented mobile-only">
        <button className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>
          Table
        </button>
        <button className={view === 'fixtures' ? 'on' : ''} onClick={() => setView('fixtures')}>
          Your fixtures
        </button>
      </div>

      <div className="league-layout">
        {showTable && (
          <div className="league-main stack">
            <select className="select" value={group.id} onChange={(e) => setGroupId(e.target.value)}>
              {g.groups.map((x) => (
                <option key={x.id} value={x.id}>
                  Tier {x.tier}: {x.name}
                  {x.id === own.id ? ' (you)' : ''}
                </option>
              ))}
            </select>
            <div className="table-wrap">
              <table className="league">
                <thead>
                  <tr>
                    <th>#</th>
                    <th className="left">Club</th>
                    <th>P</th>
                    <th className="wide-col">W</th>
                    <th className="wide-col">D</th>
                    <th className="wide-col">L</th>
                    <th className="wide-col">GF</th>
                    <th className="wide-col">GA</th>
                    <th>GD</th>
                    <th>Pts</th>
                    <th className="form-col">Form</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((r, i) => {
                    const c = g.clubs[r.clubId];
                    const zone = zoneFor(g.nation, group.tier, i + 1, group.clubIds.length);
                    if (zone) zones.add(zone);
                    return (
                      <tr key={r.clubId} className={`${c.isPlayer ? 'mine' : ''} zone-${zone ?? 'none'} tappable-row`} onClick={() => openClub(r.clubId)}>
                        <td className="pos">{i + 1}</td>
                        <td className="left club-cell">
                          <Badge badge={c.badge} kit={c.kit} size={20} />
                          <span>{c.shortName}</span>
                        </td>
                        <td>{r.played}</td>
                        <td className="wide-col">{r.won}</td>
                        <td className="wide-col">{r.drawn}</td>
                        <td className="wide-col">{r.lost}</td>
                        <td className="wide-col">{r.gf}</td>
                        <td className="wide-col">{r.ga}</td>
                        <td>{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
                        <td className="pts">{r.points}</td>
                        <td className="form-col">
                          {r.form.map((f, j) => (
                            <span key={j} className={`form ${f}`}>
                              {f}
                            </span>
                          ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="legend">
              {[...zones].filter(Boolean).map((z) => (
                <span key={z} className={`legend-item zone-${z}`}>
                  {ZONE_LABEL[z as Exclude<Zone, null>]}
                </span>
              ))}
            </div>
            <p className="fineprint">
              {rule.groupNames.length > 1 && rule.down > 0
                ? `${rule.down} clubs go down from this tier in total, picked from the bottom of all ${rule.groupNames.length} groups. `
                : ''}
              {rule.playoff ? `Places ${rule.playoff.from} to ${rule.playoff.to} play off for ${rule.playoff.winners > 1 ? `${rule.playoff.winners} promotion places` : 'promotion'}${rule.vsUpper && rule.vsUpper.lowerPos === undefined ? ', and the winner then meets a club from the tier above' : ''}.` : ''}
            </p>
          </div>
        )}

        {showFixtures && (
          <div className="fixtures league-side">
            <h2 className="section-title desktop-only">Your fixtures</h2>
            {fixtures.map((f) => {
              const home = f.home === club.id;
              const opp = anyClub(g, home ? f.away : f.home);
              const us = home ? f.homeGoals : f.awayGoals;
              const them = home ? f.awayGoals : f.homeGoals;
              const res = f.played ? (us! > them! ? 'W' : us! < them! ? 'L' : 'D') : '';
              return (
                <div
                  key={f.key}
                  className={`fixture-row tappable-row ${f.week === g.week && !f.played ? 'now' : ''} ${f.tag ? 'cup' : ''}`}
                  title={f.title || undefined}
                  role="button"
                  onClick={() => openClub(home ? f.away : f.home)}
                >
                  <span className="fx-week">{f.at}</span>
                  <span className="fx-ha">{f.neutral ? 'N' : home ? 'H' : 'A'}</span>
                  {f.tag && <span className="fx-comp">{f.tag}</span>}
                  <Badge badge={opp.badge} kit={opp.kit} size={22} />
                  <span className="fx-opp">{opp.shortName}</span>
                  {f.played ? (
                    <span className={`fx-score form ${res}`}>
                      {us}-{them}
                    </span>
                  ) : (
                    <span className="fx-score muted">–</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

type Competition = 'league' | 'cup' | 'continental' | 'history';

function CompetitionSwitch({ comp, onChange }: { comp: Competition; onChange: (c: Competition) => void }) {
  const items: [Competition, string][] = [
    ['league', 'League'],
    ['cup', 'Cup'],
    ['continental', 'Continental'],
    ['history', 'History'],
  ];
  return (
    <div className="segmented comp-switch" role="tablist" aria-label="Competition">
      {items.map(([id, label]) => (
        <button key={id} className={comp === id ? 'on' : ''} onClick={() => onChange(id)} role="tab" aria-selected={comp === id}>
          {label}
        </button>
      ))}
    </div>
  );
}
