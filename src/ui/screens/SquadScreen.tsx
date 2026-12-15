import { useState, type ReactNode } from 'react';
import { playerChemistry, teamChemistry } from '../../game/chemistry';
import { bondsFor, bondsOf, roomMood, squadInfluences, type Influence, type InfluenceTone } from '../../game/dressingRoom';
import { formatWage, playerClub, sideFor, squadOf } from '../../game/engine';
import { effectiveRating, isAvailable } from '../../game/lineup';
import { initials, shortPlayerName } from '../../game/players';
import type { GameState, Player } from '../../game/types';
import { bidFor, moodOf, moodReason, pitchRow, pitchX, ratingChange } from '../../game/squadInfo';
import { NATIONS } from '../../game/nations';
import { Avatar, Bar, Card, RatingPill, Sheet } from '../common';
import { Flag } from '../Flag';
import { band, potentialText } from '../../game/scouting';
import { LISTED_PRICE, movedThisSeason, playerValue, releaseCost, releasePlayer, setListed, windowOpen } from '../../game/transfers';
import { formatMoney } from '../../game/engine';
import { Negotiation } from '../transfers/Negotiation';
import type { ScreenProps } from '../GameShell';
import { PlayerTable, type Column, type RangeFilter } from '../table/PlayerTable';
import { ageCol, ageFilter, bandCache, moneyCol, moneyFilter, nameCol, posCol, potCol, potFilter, wageCol, wageFilter } from '../table/columns';
import { LoanSheet, LoansView } from './LoanSheet';
import { PlayerHistory } from '../pages/PlayerHistory';
import { loanedOut } from '../../game/loanOut';
import { academyLeavers, academyOf, academyPlaces, ACADEMY_LEAVE_AGE, intakeWeek, promoteToFirstTeam, releaseFromAcademy } from '../../game/academy';

type View = 'players' | 'lineup' | 'progress' | 'money' | 'mood';

const VIEWS: { id: View; label: string }[] = [
  { id: 'players', label: 'Players' },
  { id: 'lineup', label: 'Line-up' },
  { id: 'progress', label: 'Progress' },
  { id: 'money', label: 'Money' },
  { id: 'mood', label: 'Dressing room' },
];

export function SquadScreen({ g, update }: ScreenProps) {
  const club = playerClub(g);
  const manager = g.managers[club.managerId];
  const squad = squadOf(g, club.id).sort((a, b) => b.rating - a.rating);
  const [selected, setSelected] = useState<Player | null>(null);
  const [view, setView] = useState<'first' | 'academy' | 'loans'>('first');
  const [loaning, setLoaning] = useState<Player | null>(null);
  const [sub, setSub] = useState<View>('lineup');
  const chem = Math.round(teamChemistry(squad, squad, manager, bondsOf(g)));
  const wageBill = squad.reduce((s, p) => s + p.wage, 0);
  const row = (p: Player, right?: ReactNode, extra?: ReactNode) => (
    <PlayerRow key={p.id} g={g} p={p} onClick={() => setSelected(p)} right={right} extra={extra} />
  );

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
        <button className={view === 'loans' ? 'on' : ''} onClick={() => setView('loans')}>
          Loans <small>{loanedOut(g).length}</small>
        </button>
      </div>

      {view === 'academy' && <AcademyView g={g} update={update} onLoan={setLoaning} />}
      {view === 'loans' && <LoansView g={g} update={update} onLoan={setLoaning} />}

      {view === 'first' && (
        <div className="segmented compact" role="tablist">
          {VIEWS.map((v) => (
            <button key={v.id} role="tab" aria-selected={sub === v.id} className={sub === v.id ? 'on' : ''} onClick={() => setSub(v.id)}>
              {v.label}
            </button>
          ))}
        </div>
      )}

      {view === 'first' && sub === 'players' && <>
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

      <SquadTable g={g} squad={squad} onPick={setSelected} />
      </>}

      {view === 'first' && sub === 'lineup' && <LineupView g={g} squad={squad} row={row} onPick={setSelected} />}
      {view === 'first' && sub === 'progress' && <ProgressView g={g} squad={squad} onPick={setSelected} />}
      {view === 'first' && sub === 'money' && <MoneyView g={g} squad={squad} onPick={setSelected} />}
      {view === 'first' && sub === 'mood' && <MoodView g={g} squad={squad} onPick={setSelected} />}

      {selected && <PlayerSheet g={g} p={selected} squad={squad} update={update} onClose={() => setSelected(null)} />}
      {loaning && <LoanSheet g={g} p={loaning} update={update} onClose={() => setLoaning(null)} onDone={() => { setLoaning(null); setView('loans'); }} />}
    </div>
  );
}

type RowFn = (p: Player, right?: ReactNode, extra?: ReactNode) => ReactNode;

function PlayerRow({ g, p, onClick, right, extra }: { g: GameState; p: Player; onClick: () => void; right?: ReactNode; extra?: ReactNode }) {
  const club = g.clubs[p.clubId];
  const bid = bidFor(g, p.id);
  return (
    <button className="player-row" onClick={onClick}>
      <Avatar text={initials(p)} kit={club.kit} size={40} />
      <div className="pr-main">
        <div className="pr-name">
          {p.firstName} {p.lastName}
          {p.injuryWeeks > 0 && <span className="tag bad">✚ {p.injuryWeeks}w</span>}
          {p.banMatches > 0 && <span className="tag bad">Banned</span>}
          {p.listed && <span className="tag listed">Listed</span>}
        </div>
        <div className="pr-sub">
          {p.positions.join(' · ')} · {p.age}
        </div>
        {bid && <div className="bid-line">Bid {formatMoney(g, bid.fee)} from {bid.fromName}</div>}
        {extra}
      </div>
      {right ?? <RatingPill value={p.rating} />}
    </button>
  );
}

function Change({ n }: { n: number }) {
  return <span className={`delta ${n > 0 ? 'up' : n < 0 ? 'down' : ''}`}>{n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0'}</span>;
}

function LineupView({ g, squad, row, onPick }: { g: GameState; squad: Player[]; row: RowFn; onPick: (p: Player) => void }) {
  const club = playerClub(g);
  const manager = g.managers[club.managerId];
  const { lineup } = sideFor(g, club.id, squad);
  const starters = lineup.starters.map((e, i) => ({ ...e, i, p: g.players[e.playerId] }));
  const avg = starters.length ? starters.reduce((s, e) => s + e.p.rating, 0) / starters.length : 0;
  const weakest = [...starters].sort((a, b) => effectiveRating(a.p, a.slot) - effectiveRating(b.p, b.slot)).slice(0, 3);
  const weakIds = new Set(weakest.map((e) => e.i));
  const rows = [4, 3, 2, 1, 0]
    .map((r) => starters.filter((e) => pitchRow(e.slot, manager.formation) === r).sort((a, b) => pitchX(a.slot) - pitchX(b.slot) || a.i - b.i))
    .filter((r) => r.length);
  const used = new Set([...lineup.starters.map((e) => e.playerId), ...lineup.bench]);
  const rest = squad.filter((p) => !used.has(p.id));

  return (
    <div className="lineup-layout">
      <div className="lineup-pitch">
        <Card>
          <div className="kv">
            <span>Formation</span>
            <b>{manager.formation}</b>
          </div>
          <div className="kv">
            <span>Average rating of the XI</span>
            <b>{Math.round(avg)}</b>
          </div>
          <div className="muted small">
            Weakest spots: {weakest.map((e) => `${e.slot} ${Math.round(effectiveRating(e.p, e.slot))}`).join(', ')}. The team the manager would pick if the match were today.
          </div>
        </Card>
        <div className="pitch">
          {rows.map((r, ri) => (
            <div key={ri} className="pitch-row">
              {r.map((e) => {
                const out = !e.p.positions.includes(e.slot);
                return (
                  <button key={e.i} className={`pitch-spot ${weakIds.has(e.i) ? 'weak' : ''}`} onClick={() => onPick(e.p)}>
                    <RatingPill value={out ? effectiveRating(e.p, e.slot) : e.p.rating} />
                    <span className="ps-name">{shortPlayerName(e.p)}</span>
                    <span className="ps-slot">
                      {e.slot}
                      {out && ' (out of pos.)'}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="muted small">Ratings in red outline are the three weakest spots. Out-of-position players show the rating they bring to that slot.</div>
      </div>
      <div className="lineup-lists">
        {lineup.bench.length > 0 && <h2 className="section-title">Bench</h2>}
        {lineup.bench.map((id) => row(g.players[id]))}
        {rest.length > 0 && <h2 className="section-title">Not in the matchday squad</h2>}
        {rest.map((p) => row(p, undefined, !isAvailable(p) ? undefined : <div className="pr-sub">Left out by the manager</div>))}
      </div>
    </div>
  );
}

/** Injury, ban, listed and bid markers after a player's name. */
function squadTags(g: GameState) {
  return (p: Player) => {
    const bid = bidFor(g, p.id);
    return (
      <>
        {p.injuryWeeks > 0 && <span className="tag bad">✚ {p.injuryWeeks}w</span>}
        {p.banMatches > 0 && <span className="tag bad">Banned</span>}
        {p.listed && (
          <span className="tag listed" title="Transfer listed">
            L
          </span>
        )}
        {p.transferRequest === 'refused' && (
          <span className="tag bad" title="Handed in a transfer request, refused">
            Wants out
          </span>
        )}
        {bid && (
          <span className="tag good" title={`Bid ${formatMoney(g, bid.fee)} from ${bid.fromName}`}>
            Bid
          </span>
        )}
      </>
    );
  };
}

const ownRating: Column = { id: 'ovr', label: 'Ovr', title: 'Overall rating', sort: (p) => p.rating, render: (p) => <RatingPill value={p.rating} /> };

const contractCol: Column = {
  id: 'contract',
  label: 'Contract',
  title: 'Seasons left on the contract',
  sort: (p) => p.contractYears,
  render: (p) => <span className={p.contractYears <= 1 ? 'bad-text' : ''}>{p.contractYears} yr{p.contractYears === 1 ? '' : 's'}</span>,
};

const contractFilter: RangeFilter = { id: 'contract', label: 'Contract (seasons left)', get: (p) => p.contractYears };

/** Where each player stands in the manager's line-up for the next match. */
function lineupCol(g: GameState, squad: Player[]): Column {
  const { lineup } = sideFor(g, playerClub(g).id, squad);
  const start = new Map(lineup.starters.map((e, i) => [e.playerId, { slot: e.slot, i }]));
  const bench = new Set(lineup.bench);
  return {
    id: 'xi',
    label: 'XI',
    title: 'Next match: the position they start in, Sub on the bench, or – when not in the squad',
    sort: (p) => start.get(p.id)?.i ?? (bench.has(p.id) ? 20 : 30),
    render: (p) => {
      const s = start.get(p.id);
      if (s) return <span className="tpos txi">{s.slot}</span>;
      if (bench.has(p.id)) return <span className="muted">Sub</span>;
      return <span className="muted">–</span>;
    },
  };
}

function SquadTable({ g, squad, onPick }: { g: GameState; squad: Player[]; onPick: (p: Player) => void }) {
  const b = bandCache(g);
  const columns: Column[] = [
    nameCol(squadTags(g)),
    posCol,
    lineupCol(g, squad),
    ageCol,
    ownRating,
    potCol(b),
    { id: 'fit', label: 'Fit', title: 'Fitness', sort: (p) => p.fitness, render: (p) => <Meter value={p.fitness} /> },
    { id: 'morale', label: 'Mood', title: 'Morale', sort: (p) => p.morale, render: (p) => <Meter value={p.morale} /> },
    moneyCol(g, 'value', 'Value', playerValue, 'Rough market value'),
    wageCol(g),
    contractCol,
  ];
  return (
    <PlayerTable
      id="squad"
      players={squad}
      columns={columns}
      defaultSort={{ id: 'ovr', desc: true }}
      onRowClick={onPick}
      ranges={[ageFilter, { id: 'ovr', label: 'Overall', get: (p) => p.rating }, potFilter(b), moneyFilter('value', 'Value', playerValue), wageFilter(g), contractFilter]}
    />
  );
}

/** A small number with a bar under it, for fitness and morale. */
function Meter({ value }: { value: number }) {
  return (
    <span className="tmeter">
      {Math.round(value)}
      <Bar value={value} height={4} />
    </span>
  );
}

function ProgressView({ g, squad, onPick }: { g: GameState; squad: Player[]; onPick: (p: Player) => void }) {
  const up = squad.filter((p) => ratingChange(p) > 0).length;
  const down = squad.filter((p) => ratingChange(p) < 0).length;
  const b = bandCache(g);
  const columns: Column[] = [
    nameCol(squadTags(g)),
    posCol,
    ageCol,
    { id: 'start', label: 'Start', title: 'Rating at the start of the season', sort: (p) => p.seasonStartRating ?? p.rating, render: (p) => Math.round(p.seasonStartRating ?? p.rating) },
    { ...ownRating, label: 'Now' },
    { id: 'change', label: '+/−', title: 'Change since the start of the season', sort: ratingChange, render: (p) => <Change n={ratingChange(p)} /> },
    potCol(b),
  ];
  return (
    <>
      <div className="grid-2">
        <Card>
          <div className="big-number good-text">{up}</div>
          <div className="muted small">improving</div>
        </Card>
        <Card>
          <div className="big-number bad-text">{down}</div>
          <div className="muted small">declining</div>
        </Card>
      </div>
      <div className="muted small">Rating now compared with the start of the season. Players develop once a month in training.</div>
      <PlayerTable
        id="squad-progress"
        players={squad}
        columns={columns}
        defaultSort={{ id: 'change', desc: true }}
        onRowClick={onPick}
        ranges={[ageFilter, { id: 'change', label: 'Change this season', get: ratingChange }, potFilter(b)]}
      />
    </>
  );
}

function MoneyView({ g, squad, onPick }: { g: GameState; squad: Player[]; onPick: (p: Player) => void }) {
  const wageBill = squad.reduce((s, p) => s + p.wage, 0);
  const value = squad.reduce((s, p) => s + playerValue(p), 0);
  const columns: Column[] = [
    nameCol(squadTags(g)),
    posCol,
    ageCol,
    ownRating,
    moneyCol(g, 'value', 'Value', playerValue, 'Rough market value'),
    wageCol(g),
    contractCol,
    moneyCol(g, 'clause', 'Clause', (p) => p.releaseClause ?? 0, 'Release clause', '–'),
  ];
  return (
    <>
      <div className="grid-2">
        <Card>
          <div className="big-number small-num">{formatWage(g, wageBill)}</div>
          <div className="muted small">wage bill</div>
        </Card>
        <Card>
          <div className="big-number small-num">{formatMoney(g, value)}</div>
          <div className="muted small">squad value</div>
        </Card>
      </div>
      <div className="muted small">Sorted by contract length, expiring first. Value is a rough market value; clubs ask more for key players.</div>
      <PlayerTable
        id="squad-money"
        players={squad}
        columns={columns}
        defaultSort={{ id: 'contract', desc: false }}
        onRowClick={onPick}
        ranges={[ageFilter, moneyFilter('value', 'Value', playerValue), wageFilter(g), contractFilter]}
      />
    </>
  );
}

const TONE_ORDER: InfluenceTone[] = ['positive', 'negative', 'neutral'];
const TONE_TITLE: Record<InfluenceTone, string> = { positive: 'Positive influences', neutral: 'Neutral', negative: 'Negative influences' };

function MoodView({ g, squad, onPick }: { g: GameState; squad: Player[]; onPick: (p: Player) => void }) {
  const manager = g.managers[playerClub(g).managerId];
  const bonds = bondsOf(g);
  const influences = squadInfluences(squad, bonds);
  const ctx = { bonds, influences };
  const room = roomMood(squad, influences);
  const unhappy = squad.filter((p) => p.morale < 50).length;
  const happy = squad.filter((p) => p.morale >= 70).length;
  const [showNeutral, setShowNeutral] = useState(false);
  const byTone = (t: InfluenceTone) =>
    squad.filter((p) => influences.get(p.id)?.tone === t).sort((a, b) => Math.abs(influences.get(b.id)!.weight) - Math.abs(influences.get(a.id)!.weight) || b.rating - a.rating);
  const columns: Column[] = [
    nameCol(squadTags(g)),
    posCol,
    {
      id: 'mood',
      label: 'Mood',
      sort: (p) => p.morale,
      render: (p) => {
        const mood = moodOf(p);
        return <span className={`mood-tag ${mood === 'Happy' ? 'good' : mood === 'Content' ? '' : 'bad'}`}>{mood}</span>;
      },
    },
    { id: 'morale', label: 'Morale', sort: (p) => p.morale, render: (p) => <Meter value={p.morale} /> },
    { id: 'why', label: 'Why', className: 'wrap-col', align: 'left', render: (p) => <span className="muted">{moodReason(p, squad, manager, ctx)}</span> },
  ];
  const here = new Set(squad.map((p) => p.id));
  const shownBonds = bonds.filter((b) => here.has(b.a) && here.has(b.b)).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'feud' ? -1 : 1));
  return (
    <>
      <div className="grid-3">
        <Card>
          <div className={`big-number small-num ${room.tone === 'positive' ? 'good-text' : room.tone === 'negative' ? 'bad-text' : ''}`}>{room.label}</div>
          <div className="muted small">atmosphere</div>
        </Card>
        <Card>
          <div className="big-number good-text">{happy}</div>
          <div className="muted small">happy</div>
        </Card>
        <Card>
          <div className="big-number bad-text">{unhappy}</div>
          <div className="muted small">unhappy</div>
        </Card>
      </div>
      <div className="room-layout">
        <Card title="Influences" className="room-influences">
          <p className="muted small">Who lifts the dressing room and who drags it down. Everyone feels it in their chemistry. Leaders and team players help; unhappy egos, hotheads and players who want out hurt.</p>
          {TONE_ORDER.map((t) => {
            const list = byTone(t);
            if (t === 'neutral') {
              return (
                <div key={t}>
                  <button className="link-btn" onClick={() => setShowNeutral(!showNeutral)}>
                    {showNeutral ? 'Hide' : 'Show'} {list.length} neutral player{list.length === 1 ? '' : 's'}
                  </button>
                  {showNeutral && list.map((p) => <InfluenceRow key={p.id} p={p} inf={influences.get(p.id)!} onPick={onPick} />)}
                </div>
              );
            }
            return (
              <div key={t} className="influence-group">
                <h3 className={`section-title ${t === 'positive' ? 'good-text' : 'bad-text'}`}>
                  {TONE_TITLE[t]} <span className="muted">{list.length}</span>
                </h3>
                {list.length === 0 && <div className="muted small">{t === 'positive' ? 'Nobody is pulling the group together.' : 'Nobody is causing trouble.'}</div>}
                {list.map((p) => (
                  <InfluenceRow key={p.id} p={p} inf={influences.get(p.id)!} onPick={onPick} />
                ))}
              </div>
            );
          })}
        </Card>
        <Card title="Friendships and feuds" className="room-bonds">
          {shownBonds.length === 0 && <div className="muted small">No close friendships or feuds right now.</div>}
          {shownBonds.map((b) => {
            const a = g.players[b.a];
            const c = g.players[b.b];
            return (
              <div key={b.id} className={`bond-row ${b.kind}`}>
                <span className={`factor-sign ${b.kind === 'friendship' ? 'plus' : 'minus'}`}>{b.kind === 'friendship' ? '+' : '−'}</span>
                <div className="bond-main">
                  <div className="bond-names">
                    <button className="link-btn" onClick={() => onPick(a)}>{shortPlayerName(a)}</button>
                    <span className="muted">{b.kind === 'friendship' ? ' & ' : ' vs '}</span>
                    <button className="link-btn" onClick={() => onPick(c)}>{shortPlayerName(c)}</button>
                  </div>
                  <div className="muted small">
                    {b.kind === 'friendship' ? 'Friends' : 'Feud'}: {b.reason.charAt(0).toLowerCase() + b.reason.slice(1)}
                  </div>
                </div>
              </div>
            );
          })}
          <p className="muted small">Friends feel more at home and play better together; selling one upsets the other. A feud hurts both players' chemistry until it blows over or one of them leaves.</p>
        </Card>
      </div>
      <h2 className="section-title">Mood</h2>
      <div className="muted small">Least happy first. Tap a player to see everything that affects them.</div>
      <PlayerTable
        id="squad-mood"
        players={squad}
        columns={columns}
        defaultSort={{ id: 'morale', desc: false }}
        onRowClick={onPick}
        ranges={[{ id: 'morale', label: 'Morale', get: (p) => p.morale }]}
      />
    </>
  );
}

function InfluenceRow({ p, inf, onPick }: { p: Player; inf: Influence; onPick: (p: Player) => void }) {
  return (
    <button className="influence-row" onClick={() => onPick(p)}>
      <span className={`factor-sign ${inf.tone === 'positive' ? 'plus' : inf.tone === 'negative' ? 'minus' : 'zero'}`}>{inf.tone === 'positive' ? '+' : inf.tone === 'negative' ? '−' : '•'}</span>
      <span className="inf-name">{shortPlayerName(p)}</span>
      <span className="inf-label muted">{inf.label}</span>
    </button>
  );
}

export function PlayerSheet({ g, p, squad, update, onClose }: { g: ScreenProps['g']; p: Player; squad: Player[]; update: () => void; onClose: () => void }) {
  const [renewing, setRenewing] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [loaning, setLoaning] = useState(false);
  if (loaning) return <LoanSheet g={g} p={p} update={update} onClose={() => setLoaning(false)} onDone={onClose} />;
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
  const chem = playerChemistry(p, squad, manager, { bonds: bondsOf(g) });
  const inf = squadInfluences(squad, bondsOf(g)).get(p.id);
  const myBonds = bondsFor(g, p);
  const nat = p.nationality === 'RoW' ? 'Rest of world' : NATIONS[p.nationality as keyof typeof NATIONS]?.name;
  const bid = bidFor(g, p.id);
  const change = ratingChange(p);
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
      {bid && (
        <div className="notice">
          <b>{bid.fromName}</b> have bid {formatMoney(g, bid.fee)} for {p.lastName}. Answer it under Transfers → Selling.
        </div>
      )}
      {p.listed && (
        <div className="notice">
          {p.lastName} is on the transfer list. Clubs bid around {formatMoney(g, Math.round(playerValue(p) * LISTED_PRICE))}
          {windowOpen(g) ? '.' : ' once the window opens.'}
        </div>
      )}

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

      <div className="kv">
        <span>Rating since the start of the season</span>
        <b>
          {Math.round(p.seasonStartRating ?? p.rating)} → {Math.round(p.rating)} <Change n={change} />
        </b>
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

      {p.transferRequest && (
        <div className="notice bad">
          {p.lastName} has handed in a transfer request{p.transferRequest === 'refused' ? ' and you refused it. He is unsettling the dressing room until he cheers up or leaves.' : ' and is on the transfer list.'} His value is lower while he wants out.
        </div>
      )}

      {(inf || myBonds.length > 0) && <h3>In the dressing room</h3>}
      {inf && (
        <div className="factor">
          <span className={`factor-sign ${inf.tone === 'positive' ? 'plus' : inf.tone === 'negative' ? 'minus' : 'zero'}`}>{inf.tone === 'positive' ? '+' : inf.tone === 'negative' ? '−' : '•'}</span>
          <span>{inf.label}</span>
        </div>
      )}
      {myBonds.map(({ bond, other }) => (
        <div key={bond.id} className="factor">
          <span className={`factor-sign ${bond.kind === 'friendship' ? 'plus' : 'minus'}`}>{bond.kind === 'friendship' ? '+' : '−'}</span>
          <span>
            {bond.kind === 'friendship' ? 'Friends with' : 'Feuding with'} {other.firstName} {other.lastName}
            {other.clubId !== p.clubId ? ' (left the club)' : ''} <span className="muted small">· {bond.reason}</span>
          </span>
        </div>
      ))}

      <h3>What drives their chemistry</h3>
      <div className="factors">
        {chem.factors.map((f) => (
          <div key={f.label} className="factor">
            <span className={`factor-sign ${f.value > 0.5 ? 'plus' : f.value < -0.5 ? 'minus' : 'zero'}`}>{f.value > 0.5 ? '+' : f.value < -0.5 ? '−' : '•'}</span>
            <span>{f.label}</span>
          </div>
        ))}
      </div>

      <h3>Career</h3>
      <PlayerHistory g={g} p={p} />

      <h3>Contract</h3>
      <div className="kv">
        <span>Wage</span>
        <b>{formatWage(g, p.wage)}</b>
      </div>
      <div className="kv">
        <span>Market value</span>
        <b>{formatMoney(g, playerValue(p))}</b>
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
      {movedThisSeason(g, p) && <div className="muted small">Joined this season: he can't be sold or listed until next season.</div>}
      <div className="btn-row">
        <button className="btn" onClick={() => setRenewing(true)}>
          New contract
        </button>
        <button
          className="btn"
          disabled={!p.listed && movedThisSeason(g, p)}
          onClick={() => {
            setListed(g, p.id, !p.listed);
            update();
          }}
        >
          {p.listed ? 'Take off list' : 'List for sale'}
        </button>
        <button className="btn" onClick={() => setLoaning(true)}>
          Loan out
        </button>
        <button className="btn ghost" onClick={() => setReleasing(true)}>
          Release
        </button>
      </div>
      {!p.listed && (
        <div className="muted small">Listing tells other clubs he's for sale: more bids come in, but nearer {Math.round(LISTED_PRICE * 100)}% of his value. Most players are a little hurt to be listed.</div>
      )}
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

function AcademyView({ g, update, onLoan }: ScreenProps & { onLoan: (p: Player) => void }) {
  const club = playerClub(g);
  const kids = academyOf(g);
  const [msg, setMsg] = useState<string | null>(null);
  const [picked, setPicked] = useState<Player | null>(null);
  const bands = bandCache(g);
  const weeksToIntake = intakeWeek(g) - g.week;
  const leavers = academyLeavers(g);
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
          Youngsters train and grow here without counting towards the squad. They don't play matches, so they grow more slowly than players who do: loan them out for match time. Promote the best to the first team; anyone still here at {ACADEMY_LEAVE_AGE} leaves. A better academy
          brings more and better kids. Upgrade it under Club → Stadium.
        </p>
      </Card>
      {msg && <div className="talk-msg">{msg}</div>}
      {leavers.length > 0 && (
        <div className="talk-msg">
          Leaving when the next season starts unless promoted: {leavers.map((p) => `${p.firstName} ${p.lastName}`).join(', ')}.
        </div>
      )}
      <PlayerTable
        id="academy"
        players={kids}
        columns={[nameCol(), posCol, ageCol, ownRating, potCol(bands)]}
        defaultSort={{ id: 'pot', desc: true }}
        onRowClick={setPicked}
        ranges={[ageFilter, { id: 'ovr', label: 'Overall', get: (p) => p.rating }, potFilter(bands)]}
        empty="The academy is empty until the next intake."
      />
      <div className="muted small">Tap a youngster to promote, loan out or release him.</div>
      {picked && (
        <Sheet title={`${picked.firstName} ${picked.lastName}`} onClose={() => setPicked(null)}>
          <div className="player-head">
            <Avatar text={initials(picked)} kit={club.kit} size={56} />
            <div>
              <div className="chips">
                <span className="chip">{picked.positions.join(' · ')}</span>
                <span className="chip">Age {picked.age}</span>
                {leavers.includes(picked) && <span className="chip">Leaves this summer</span>}
                <span className="chip">Potential {potentialText(bands(picked))}</span>
              </div>
            </div>
            <RatingPill value={picked.rating} />
          </div>
          <div className="btn-row">
            <button
              className="btn primary"
              onClick={() => {
                setMsg(promoteToFirstTeam(g, picked.id) ?? `${picked.firstName} ${picked.lastName} joins the first team.`);
                setPicked(null);
                update();
              }}
            >
              Promote
            </button>
            <button
              className="btn"
              onClick={() => {
                onLoan(picked);
                setPicked(null);
              }}
            >
              Loan out
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                releaseFromAcademy(g, picked.id);
                setMsg(`${picked.firstName} ${picked.lastName} has been released.`);
                setPicked(null);
                update();
              }}
            >
              Release
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
