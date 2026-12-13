import { useState } from 'react';
import { aggregate, anyClub, countryName, cupStatus, nationOf, tieNote } from '../../game/cups';
import { computeTable } from '../../game/league';
import { CUPS } from '../../game/config';
import type { CupRound, CupTie, GameState } from '../../game/types';
import { Badge, Card } from '../common';
import { Flag } from '../Flag';

/** Shown in the League tab: the domestic cup round by round. */
export function DomesticCupView({ g }: { g: GameState }) {
  const cup = g.cup;
  const [picked, setPicked] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  if (!cup) {
    return (
      <Card>
        <b>The cup starts next season</b>
        <div className="muted small">Every club in all five tiers enters the national cup at the start of each season.</div>
      </Card>
    );
  }
  const index = picked ?? cup.rounds.length - 1;
  const round = cup.rounds[index];
  const me = g.playerClubId;
  const ties = [...round.ties].sort((a, b) => Number(involves(b, me)) - Number(involves(a, me)));
  const shown = all ? ties : ties.slice(0, 16);
  return (
    <div className="stack">
      <Card className="cup-head">
        <div className="cup-title">🏆 {cup.name}</div>
        <div className="small">{cupStatus(g, 'cup')}</div>
        {cup.winner !== undefined && cup.winner !== me && <div className="muted small">Winners: {anyClub(g, cup.winner).name}</div>}
        <div className="muted small">One-off ties. The club from the lower tier plays at home, and a draw goes straight to penalties. The final is at a neutral ground.</div>
      </Card>
      <RoundPicker
        rounds={cup.rounds}
        names={cup.roundNames}
        index={index}
        onPick={(i) => {
          setPicked(i);
          setAll(false);
        }}
      />
      <div className="muted small">
        {round.name}, week {round.weeks[0] + 1} · {round.ties.length} tie{round.ties.length === 1 ? '' : 's'}
        {round.byes.length ? ` · ${round.byes.length} clubs come in at the next round` : ''}
        {round.byes.includes(me) ? ' (you included)' : ''}
      </div>
      <div className="ties">
        {shown.map((t) => (
          <TieRow key={t.id} g={g} t={t} round={round} flags={false} />
        ))}
      </div>
      {ties.length > shown.length && (
        <button className="btn ghost" onClick={() => setAll(true)}>
          Show all {ties.length} ties
        </button>
      )}
      {cup.rounds.length < cup.roundNames.length && (
        <div className="muted small">
          Still to come:{' '}
          {cup.roundNames
            .slice(cup.rounds.length)
            .map((n, i) => `${n} (week ${cup.schedule[cup.rounds.length + i][0] + 1})`)
            .join(', ')}
        </div>
      )}
    </div>
  );
}

/** Shown in the League tab: the Continental Champions Cup groups and knockout rounds. */
export function ContinentalView({ g }: { g: GameState }) {
  const cc = g.continental;
  const me = g.playerClubId;
  const [view, setView] = useState<'groups' | 'knockout'>(cc && cc.knockout.length ? 'knockout' : 'groups');
  const [picked, setPicked] = useState<number | null>(null);
  if (!cc) {
    return (
      <Card>
        <b>The Continental Champions Cup</b>
        <div className="muted small">
          The best clubs of eight nations meet in groups, then two-legged knockout rounds and a one-off final. It starts again next season. Finish in the top{' '}
          {CUPS.continentalPlaces} of the top tier to get in. Winning it is the ultimate goal.
        </div>
      </Card>
    );
  }
  const index = picked ?? cc.knockout.length - 1;
  const myGroup = cc.groups.find((x) => x.clubIds.includes(me));
  const groups = myGroup ? [myGroup, ...cc.groups.filter((x) => x !== myGroup)] : cc.groups;
  return (
    <div className="stack">
      <Card className="cup-head">
        <div className="cup-title">⭐ {cc.name}</div>
        <div className="small">{cupStatus(g, 'continental')}</div>
        {cc.winner !== undefined && cc.winner !== me && (
          <div className="muted small">
            Winners: {anyClub(g, cc.winner).name} ({countryName(nationOf(g, cc.winner))})
          </div>
        )}
        <div className="muted small">
          32 clubs from eight nations. Top two in each group go through to two-legged knockout rounds; a level tie goes to penalties. The final is one match at a neutral ground.
          Winning it is the ultimate goal.
        </div>
      </Card>
      <div className="segmented compact">
        <button className={view === 'groups' ? 'on' : ''} onClick={() => setView('groups')}>
          Groups
        </button>
        <button className={view === 'knockout' ? 'on' : ''} onClick={() => setView('knockout')} disabled={!cc.knockout.length}>
          Knockout{cc.knockout.length ? '' : ` (from week ${cc.koSchedule[0][0] + 1})`}
        </button>
      </div>
      {view === 'groups' && (
        <div className="cc-groups">
          {groups.map((grp) => {
            const table = computeTable(grp);
            const done = grp.fixtures.filter((f) => f.played).length;
            return (
              <div key={grp.id} className={`card cc-group ${grp === myGroup ? 'mine-group' : ''}`}>
                <div className="row-between">
                  <b>{grp.name}</b>
                  <span className="muted small">{done === 0 ? `starts week ${cc.groupWeeks[0] + 1}` : `${done / 2} of 6 matchdays`}</span>
                </div>
                <table className="league mini">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th className="left">Club</th>
                      <th>P</th>
                      <th>GD</th>
                      <th>Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {table.map((r, i) => {
                      const c = anyClub(g, r.clubId);
                      return (
                        <tr key={r.clubId} className={`${c.isPlayer ? 'mine' : ''} ${i < 2 ? 'zone-promotion' : 'zone-none'}`}>
                          <td className="pos">{i + 1}</td>
                          <td className="left club-cell">
                            <Badge badge={c.badge} kit={c.kit} size={18} />
                            <span>{c.shortName}</span>
                            <span className="cc-flag">
                              <Flag nation={nationOf(g, r.clubId)} width={16} />
                            </span>
                          </td>
                          <td>{r.played}</td>
                          <td>{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
                          <td className="pts">{r.points}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}
      {view === 'knockout' && cc.knockout.length > 0 && (
        <>
          <RoundPicker rounds={cc.knockout} names={['Last 16', 'Quarter-finals', 'Semi-finals', 'Final']} index={index} onPick={setPicked} />
          <div className="muted small">
            {cc.knockout[index].weeks.length > 1 ? `Weeks ${cc.knockout[index].weeks.map((w) => w + 1).join(' and ')}` : `Week ${cc.knockout[index].weeks[0] + 1}, neutral ground`}
          </div>
          <div className="ties">
            {[...cc.knockout[index].ties]
              .sort((a, b) => Number(involves(b, me)) - Number(involves(a, me)))
              .map((t) => (
                <TieRow key={t.id} g={g} t={t} round={cc.knockout[index]} flags />
              ))}
          </div>
        </>
      )}
    </div>
  );
}

function involves(t: CupTie, id: number): boolean {
  return t.home === id || t.away === id;
}

function RoundPicker({ rounds, names, index, onPick }: { rounds: CupRound[]; names: string[]; index: number; onPick: (i: number) => void }) {
  return (
    <div className="round-chips" role="tablist">
      {names.map((n, i) => (
        <button key={n} className={`chip ${i === index ? 'on' : ''}`} disabled={i >= rounds.length} onClick={() => onPick(i)} role="tab" aria-selected={i === index}>
          {n}
        </button>
      ))}
    </div>
  );
}

function TieRow({ g, t, round, flags }: { g: GameState; t: CupTie; round: CupRound; flags: boolean }) {
  const h = anyClub(g, t.home);
  const a = anyClub(g, t.away);
  const mine = h.isPlayer || a.isPlayer;
  const [hg, ag] = aggregate(t);
  const legsLeft = round.weeks.length - t.legs.length;
  const note = tieNote(g, t);
  const side = (id: number, c: typeof h) => (
    <span className={`tie-club ${t.winner === id ? 'won' : t.winner !== undefined ? 'lost' : ''}`}>
      <Badge badge={c.badge} kit={c.kit} size={20} />
      <span className="tie-name">{c.shortName}</span>
      {flags ? <Flag nation={nationOf(g, id)} width={16} /> : <span className="muted tie-tier">T{g.groups.find((x) => x.clubIds.includes(id))?.tier}</span>}
    </span>
  );
  return (
    <div className={`tie-row ${mine ? 'mine' : ''}`}>
      {side(t.home, h)}
      <span className="tie-score">
        {t.legs.length ? `${hg} - ${ag}` : 'v'}
        {t.legs.length > 0 && t.twoLegs && <small>{legsLeft ? `1st leg` : 'agg'}</small>}
      </span>
      {side(t.away, a)}
      {note && t.pens && <span className="tie-note">{note}</span>}
    </div>
  );
}
