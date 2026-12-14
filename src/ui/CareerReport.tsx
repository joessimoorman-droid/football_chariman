import { careerReport, type LegendRow, type SeasonRow } from '../game/career';
import { clubNames, formatMoney, ordinal, playerGroup } from '../game/engine';
import { computeTable } from '../game/league';
import type { GameState } from '../game/types';
import { Card } from './common';

const OUTCOME: Record<SeasonRow['outcome'], { mark: string; label: string; cls: string }> = {
  champions: { mark: '🏆', label: 'Champions', cls: 'good' },
  promoted: { mark: '▲', label: 'Promoted', cls: 'good' },
  relegated: { mark: '▼', label: 'Relegated', cls: 'bad' },
  stayed: { mark: '', label: '', cls: '' },
  playing: { mark: '…', label: 'In progress', cls: '' },
};

/** Builds the report for the club as it stands. */
export function useCareerReport(g: GameState) {
  const group = playerGroup(g);
  const table = computeTable(group, clubNames(g));
  const position = table.findIndex((r) => r.clubId === g.playerClubId) + 1;
  return careerReport(g, group.tier, group.name, position);
}

/**
 * The full career summary: season by season, trophies, club legends,
 * transfers, records and how the club grew. Used when the career ends, on
 * the victory screen and under League → History.
 */
export function CareerReport({ g, showTitles = true }: { g: GameState; showTitles?: boolean }) {
  const r = useCareerReport(g);
  const money = (n: number) => formatMoney(g, n);
  const net = r.received - r.spent;
  return (
    <>
      <Card title="The journey" className="career-overview">
        <div className="career-stats">
          <Stat value={r.seasons} label={r.seasons === 1 ? 'season' : 'seasons'} />
          <Stat value={r.promotions} label={r.promotions === 1 ? 'promotion' : 'promotions'} />
          <Stat value={r.titles.length} label={r.titles.length === 1 ? 'trophy' : 'trophies'} />
          <Stat value={`Tier ${r.bestTier}`} label="highest level" />
        </div>
        <p className="muted small">
          Took over a tier {r.startTier} club in {r.startSeason}.{r.relegations ? ` ${r.relegations} relegation${r.relegations === 1 ? '' : 's'} along the way.` : ''}
          {r.firstTitle ? ` First trophy: ${r.firstTitle}.` : ''}
        </p>
      </Card>

      {showTitles && (
        <Card title="Trophy cabinet">
          {r.titles.length ? (
            <ul className="plain-list trophy-list">
              {r.titles.map((t, i) => (
                <li key={`${t}-${i}`}>🏆 {t}</li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No trophies yet. Promotions count as progress, not silverware.</p>
          )}
        </Card>
      )}

      <Card title="Season by season" className="wide-card">
        {r.table.length ? (
          <div className="career-table-wrap">
            <table className="league career-table">
              <thead>
                <tr>
                  <th className="left">Season</th>
                  <th className="left">League</th>
                  <th>Pos</th>
                  <th className="left">Top scorer</th>
                  <th className="left desk-col">Cups</th>
                </tr>
              </thead>
              <tbody>
                {[...r.table].reverse().map((s) => {
                  const o = OUTCOME[s.outcome];
                  return (
                    <tr key={s.season}>
                      <td className="left">{s.season}</td>
                      <td className="left">
                        <div>{s.league}</div>
                        {o.label && <div className={`small outcome ${o.cls}`}>{o.mark} {o.label}</div>}
                        {s.cups.length > 0 && (
                          <div className="small muted mobile-only">
                            {s.cups.map((c) => (
                              <div key={c}>{c}</div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="pts">{s.position ? (s.live ? `${ordinal(s.position)}*` : ordinal(s.position)) : '–'}</td>
                      <td className="left small">{s.topScorer ?? '–'}</td>
                      <td className="left small desk-col">
                        {s.cups.length
                          ? s.cups.map((c) => (
                              <div key={c}>{c}</div>
                            ))
                          : '–'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted small">Your first season is still to be played.</p>
        )}
        {r.table.some((s) => s.live) && <p className="fineprint">* Current position, season still under way.</p>}
      </Card>

      <Card title="Club legends">
        <LegendList title="Most appearances" rows={r.appearances} value={(t) => `${t.apps} apps`} />
        <div style={{ height: 10 }} />
        <LegendList title="Top scorers" rows={r.scorers} value={(t) => `${t.goals} goal${t.goals === 1 ? '' : 's'}`} />
        <p className="fineprint">Counted from the seasons played under you. Players still at the club are marked <span className="current-dot">●</span>.</p>
      </Card>

      <Card title="Transfers">
        <div className="kv">
          <span>Spent on fees</span>
          <b>{money(r.spent)}</b>
        </div>
        <div className="kv">
          <span>Received in fees</span>
          <b>{money(r.received)}</b>
        </div>
        <div className="kv">
          <span>Net</span>
          <b className={net >= 0 ? 'good-text' : 'bad-text'}>
            {net >= 0 ? '+' : ''}
            {money(net)}
          </b>
        </div>
        <div className="career-sub">Biggest signings</div>
        {r.signings.length ? (
          r.signings.map((t, i) => (
            <div className="kv" key={`in-${i}`}>
              <span>
                {t.playerName} <span className="muted small">from {t.fromName}</span>
              </span>
              <b>{money(t.fee)}</b>
            </div>
          ))
        ) : (
          <p className="muted small">No paid signings yet.</p>
        )}
        <div className="career-sub">Biggest sales</div>
        {r.sales.length ? (
          r.sales.map((t, i) => (
            <div className="kv" key={`out-${i}`}>
              <span>
                {t.playerName} <span className="muted small">to {t.toName}</span>
              </span>
              <b>{money(t.fee)}</b>
            </div>
          ))
        ) : (
          <p className="muted small">No sales yet.</p>
        )}
      </Card>

      <Card title="Records">
        <div className="kv">
          <span>Biggest win</span>
          <b>{r.biggestWin ?? '–'}</b>
        </div>
        <div className="kv">
          <span>Record home crowd</span>
          <b>{r.recordCrowd ?? '–'}</b>
        </div>
        <div className="kv">
          <span>Most money in the bank</span>
          <b>{r.peakBalance ? `${money(r.peakBalance.amount)} (${r.peakBalance.season})` : '–'}</b>
        </div>
      </Card>

      <Card title="How the club grew">
        {r.growth.map((x) => (
          <div className="kv" key={x.label}>
            <span>{x.label}</span>
            <b>
              {x.from !== undefined && x.from !== x.to && (
                <span className="muted">{x.money ? money(x.from) : x.from.toLocaleString('en-GB')} → </span>
              )}
              {x.money ? money(x.to) : x.to.toLocaleString('en-GB')}
            </b>
          </div>
        ))}
        <div className="kv">
          <span>Ground</span>
          <b>{g.stadium.name}</b>
        </div>
        {r.growth.some((x) => x.from === undefined && !x.money) && <p className="fineprint">Starting figures are only kept for careers started after this summary was added.</p>}
      </Card>
    </>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="career-stat">
      <div className="big-number">{value}</div>
      <div className="muted small">{label}</div>
    </div>
  );
}

function LegendList({ title, rows, value }: { title: string; rows: LegendRow[]; value: (t: LegendRow) => string }) {
  return (
    <>
      <div className="career-sub">{title}</div>
      {rows.length ? (
        <ol className="plain-list legend-list">
          {rows.map((t, i) => (
            <li key={`${t.name}-${i}`}>
              <span>
                {t.name} <span className="muted small">{t.position}</span>
                {t.current && <span className="current-dot" title="Still at the club"> ●</span>}
              </span>
              <b>{value(t)}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted small">Nobody yet.</p>
      )}
    </>
  );
}
