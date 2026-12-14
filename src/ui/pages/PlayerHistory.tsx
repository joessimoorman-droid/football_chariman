import type { ReactNode } from 'react';
import { anyClub, seasonLabel } from '../../game/cups';
import { careerRows, careerTotals } from '../../game/playerHistory';
import type { GameState, Player } from '../../game/types';
import { Badge } from '../common';
import { openClub } from './pages';

/** A button that opens a club's page. Renders plain text for clubs outside the game. */
export function ClubLink({ g, id, className, children }: { g: GameState; id: number; className?: string; children: ReactNode }) {
  if (!anyClub(g, id)) return <span className={className}>{children}</span>;
  return (
    <button
      type="button"
      className={`club-link ${className ?? ''}`}
      onClick={(e) => {
        e.stopPropagation();
        openClub(id);
      }}
    >
      {children}
    </button>
  );
}

function avg(r: { a: number; r?: number }): string {
  return r.a && r.r ? (r.r / 100).toFixed(2) : '–';
}

/** Season by season: club, appearances, goals, assists and average match rating. */
export function PlayerHistory({ g, p }: { g: GameState; p: Player }) {
  const rows = careerRows(g, p);
  const totals = careerTotals(rows);
  if (!rows.length) return <div className="muted small">No seasons on record yet.</div>;
  const recordedFrom = rows[0].s;
  return (
    <div className="stack-tight">
      <div className="table-wrap history-wrap">
        <table className="league history-table">
          <thead>
            <tr>
              <th className="left">Season</th>
              <th className="left">Club</th>
              <th title="Appearances">Apps</th>
              <th title="Goals">Gls</th>
              <th title="Assists">Ast</th>
              <th title="Average match rating">Avg</th>
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((r, i) => {
              const c = r.c > 0 ? anyClub(g, r.c) : undefined;
              const name = c?.shortName ?? r.n ?? 'Unknown';
              return (
                <tr key={i} className={`${r.current ? 'current' : ''} ${c?.isPlayer ? 'mine' : ''}`}>
                  <td className="left season-cell">
                    {seasonLabel(r.s)}
                    {r.current && <small className="muted"> now</small>}
                  </td>
                  <td className="left">
                    {c ? (
                      <ClubLink g={g} id={r.c} className="club-cell">
                        <Badge badge={c.badge} kit={c.kit} size={18} />
                        <span>{name}</span>
                      </ClubLink>
                    ) : (
                      <span className="club-cell">
                        <span>{name}</span>
                      </span>
                    )}
                    <span className="history-sub muted">
                      {r.t > 0 ? (r.t >= 6 ? 'Non-league' : `Tier ${r.t}`) : 'Abroad'}
                      {r.l ? ' · on loan' : ''}
                    </span>
                  </td>
                  <td>{r.a}</td>
                  <td>{r.g}</td>
                  <td>{r.as ?? 0}</td>
                  <td>{avg(r)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td className="left" colSpan={2}>
                Total
              </td>
              <td>{totals.apps}</td>
              <td>{totals.goals}</td>
              <td>{totals.assists}</td>
              <td>{totals.avg === null ? '–' : totals.avg.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {p.age - (g.season - recordedFrom) > 18 && <div className="muted small">Records start in {seasonLabel(recordedFrom)}.</div>}
    </div>
  );
}
