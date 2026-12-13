import { useState } from 'react';
import { playerChemistry, teamChemistry } from '../../game/chemistry';
import { formatWage, playerClub, squadOf } from '../../game/engine';
import { isAvailable } from '../../game/lineup';
import { initials } from '../../game/players';
import { lineOf, type Line } from '../../game/positions';
import type { Player } from '../../game/types';
import { NATIONS } from '../../game/nations';
import { Avatar, Bar, Card, RatingPill, Sheet } from '../common';
import { Flag } from '../Flag';
import { band, potentialText } from '../../game/scouting';
import { releaseCost, releasePlayer } from '../../game/transfers';
import { formatMoney } from '../../game/engine';
import { Negotiation } from '../transfers/Negotiation';
import type { ScreenProps } from '../GameShell';
import { academyOf, academyPlaces, ACADEMY_LEAVE_AGE, intakeWeek, promoteToFirstTeam, releaseFromAcademy } from '../../game/academy';

const LINES: { id: Line; label: string }[] = [
  { id: 'GK', label: 'Goalkeepers' },
  { id: 'DEF', label: 'Defenders' },
  { id: 'MID', label: 'Midfielders' },
  { id: 'ATT', label: 'Attackers' },
];

export function SquadScreen({ g, update }: ScreenProps) {
  const club = playerClub(g);
  const manager = g.managers[club.managerId];
  const squad = squadOf(g, club.id).sort((a, b) => b.rating - a.rating);
  const [selected, setSelected] = useState<Player | null>(null);
  const [view, setView] = useState<'first' | 'academy'>('first');
  const chem = Math.round(teamChemistry(squad, squad, manager));
  const wageBill = squad.reduce((s, p) => s + p.wage, 0);

  return (
    <div className="stack">
      <Card className="manager-card">
        <div className="muted small">Manager</div>
        <div className="manager-name">{manager.name}</div>
        <div className="chips">
          <span className="chip">Quality {Math.round(manager.quality)}</span>
          <span className="chip">{manager.style}</span>
          <span className="chip">{manager.formation}</span>
          <span className="chip">{manager.personality}</span>
        </div>
        <div className="muted small">The manager picks the team and formation for every match.</div>
      </Card>

      <div className="segmented">
        <button className={view === 'first' ? 'on' : ''} onClick={() => setView('first')}>
          First team <small>{squad.length}</small>
        </button>
        <button className={view === 'academy' ? 'on' : ''} onClick={() => setView('academy')}>
          Academy <small>{academyOf(g).length}</small>
        </button>
      </div>

      {view === 'academy' && <AcademyView g={g} update={update} />}

      {view === 'first' && <>
      <div className="grid-3">
        <Card>
          <div className="big-number">{squad.length}</div>
          <div className="muted small">players</div>
        </Card>
        <Card>
          <div className="big-number">{chem}</div>
          <div className="muted small">chemistry</div>
        </Card>
        <Card>
          <div className="big-number small-num">{formatWage(g, wageBill)}</div>
          <div className="muted small">wage bill</div>
        </Card>
      </div>

      {LINES.map((line) => {
        const players = squad.filter((p) => lineOf(p.positions[0]) === line.id);
        if (players.length === 0) return null;
        return (
          <div key={line.id} className="stack-tight">
            <h2 className="section-title">{line.label}</h2>
            {players.map((p) => (
              <button key={p.id} className="player-row" onClick={() => setSelected(p)}>
                <Avatar text={initials(p)} kit={club.kit} size={40} />
                <div className="pr-main">
                  <div className="pr-name">
                    {p.firstName} {p.lastName}
                    {p.injuryWeeks > 0 && <span className="tag bad">✚ {p.injuryWeeks}w</span>}
                    {p.banMatches > 0 && <span className="tag bad">Banned</span>}
                  </div>
                  <div className="pr-sub">
                    {p.positions.join(' · ')} · {p.age}
                  </div>
                  <Bar value={p.fitness} height={5} />
                </div>
                <RatingPill value={p.rating} />
              </button>
            ))}
          </div>
        );
      })}
      </>}

      {selected && <PlayerSheet g={g} p={selected} squad={squad} update={update} onClose={() => setSelected(null)} />}
    </div>
  );
}

function PlayerSheet({ g, p, squad, update, onClose }: { g: ScreenProps['g']; p: Player; squad: Player[]; update: () => void; onClose: () => void }) {
  const [renewing, setRenewing] = useState(false);
  const [releasing, setReleasing] = useState(false);
  if (renewing)
    return (
      <Negotiation
        g={g}
        p={p}
        renewal
        onClose={() => setRenewing(false)}
        onDone={() => {
          update();
          setRenewing(false);
        }}
      />
    );
  const club = g.clubs[p.clubId];
  const manager = g.managers[club.managerId];
  const chem = playerChemistry(p, squad, manager);
  const nat = p.nationality === 'RoW' ? 'Rest of world' : NATIONS[p.nationality as keyof typeof NATIONS]?.name;
  const avgRating = p.seasonApps ? (p.seasonRatingSum / p.seasonApps).toFixed(1) : '–';
  return (
    <Sheet title={`${p.firstName} ${p.lastName}`} onClose={onClose}>
      <div className="player-head">
        <Avatar text={initials(p)} kit={club.kit} size={64} />
        <div>
          <div className="chips">
            <span className="chip">{p.positions.join(' · ')}</span>
            <span className="chip">Age {p.age}</span>
            <span className="chip">
              <Flag nation={p.nationality} width={18} /> {nat}
            </span>
          </div>
          <div className="chips">
            <span className="chip">{p.personality}</span>
            {p.traits.map((t) => (
              <span key={t} className="chip">
                {t}
              </span>
            ))}
          </div>
        </div>
        <RatingPill value={p.rating} />
      </div>
      <div className="muted small">Potential (Head of Youth's estimate): {potentialText(band(g, p))}</div>

      <div className="grid-3">
        <div className="stat">
          <div className="stat-value">{p.seasonApps}</div>
          <div className="stat-label">apps</div>
        </div>
        <div className="stat">
          <div className="stat-value">{p.seasonGoals}</div>
          <div className="stat-label">goals</div>
        </div>
        <div className="stat">
          <div className="stat-value">{avgRating}</div>
          <div className="stat-label">avg rating</div>
        </div>
      </div>

      <div className="meter-row">
        <span>Fitness</span>
        <Bar value={p.fitness} />
      </div>
      <div className="meter-row">
        <span>Morale</span>
        <Bar value={p.morale} />
      </div>
      <div className="meter-row">
        <span>Chemistry {chem.value}</span>
        <Bar value={chem.value} />
      </div>

      <h3>What drives their chemistry</h3>
      <div className="factors">
        {chem.factors.map((f) => (
          <div key={f.label} className="factor">
            <span className={`factor-sign ${f.value > 0.5 ? 'plus' : f.value < -0.5 ? 'minus' : 'zero'}`}>{f.value > 0.5 ? '+' : f.value < -0.5 ? '−' : '•'}</span>
            <span>{f.label}</span>
          </div>
        ))}
      </div>

      <h3>Contract</h3>
      <div className="kv">
        <span>Wage</span>
        <b>{formatWage(g, p.wage)}</b>
      </div>
      <div className="kv">
        <span>Years left</span>
        <b>{p.contractYears}{p.contractYears === 1 ? ' (leaves for free next summer)' : ''}</b>
      </div>
      {p.releaseClause && (
        <div className="kv">
          <span>Release clause</span>
          <b>{formatMoney(g, p.releaseClause)}</b>
        </div>
      )}
      {!isAvailable(p) && <div className="muted small">Not available for selection.</div>}
      <div className="btn-row">
        <button className="btn" onClick={() => setRenewing(true)}>
          New contract
        </button>
        <button className="btn ghost" onClick={() => setReleasing(true)}>
          Release
        </button>
      </div>
      {releasing && (
        <div className="notice bad">
          Releasing {p.lastName} costs {formatMoney(g, releaseCost(p))} (half the wages left on the contract).
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button
              className="btn danger"
              onClick={() => {
                releasePlayer(g, p.id);
                update();
                onClose();
              }}
            >
              Release
            </button>
            <button className="btn" onClick={() => setReleasing(false)}>
              Keep
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function AcademyView({ g, update }: ScreenProps) {
  const club = playerClub(g);
  const kids = academyOf(g).sort((a, b) => b.potential - a.potential);
  const [msg, setMsg] = useState<string | null>(null);
  const weeksToIntake = intakeWeek(g) - g.week;
  return (
    <>
      <Card title={`Youth academy, level ${club.academy}/10`}>
        <div className="kv">
          <span>Places</span>
          <b>
            {kids.length} / {academyPlaces(club.academy)}
          </b>
        </div>
        <div className="kv">
          <span>Next intake</span>
          <b>{g.phase !== 'season' || weeksToIntake < 0 ? 'next season' : weeksToIntake === 0 ? 'this week' : `in ${weeksToIntake} week${weeksToIntake === 1 ? '' : 's'}`}</b>
        </div>
        <p className="muted small">
          Youngsters train and grow here without counting towards the squad. Promote the best to the first team; anyone still here at {ACADEMY_LEAVE_AGE} leaves. A better academy
          brings more and better kids. Upgrade it under Club → Stadium.
        </p>
      </Card>
      {msg && <div className="talk-msg">{msg}</div>}
      {kids.length === 0 && <p className="muted small">The academy is empty until the next intake.</p>}
      {kids.map((p) => (
        <div key={p.id} className="player-row as-div">
          <Avatar text={initials(p)} kit={club.kit} size={40} />
          <div className="pr-main">
            <div className="pr-name">
              {p.firstName} {p.lastName}
            </div>
            <div className="pr-sub">
              {p.positions.join(' · ')} · {p.age} · potential {potentialText(band(g, p))}
            </div>
            <div className="row-actions">
              <button
                className="btn small primary"
                onClick={() => {
                  setMsg(promoteToFirstTeam(g, p.id) ?? `${p.firstName} ${p.lastName} joins the first team.`);
                  update();
                }}
              >
                Promote
              </button>
              <button
                className="btn small ghost"
                onClick={() => {
                  releaseFromAcademy(g, p.id);
                  setMsg(`${p.firstName} ${p.lastName} has been released.`);
                  update();
                }}
              >
                Release
              </button>
            </div>
          </div>
          <RatingPill value={p.rating} />
        </div>
      ))}
    </>
  );
}
