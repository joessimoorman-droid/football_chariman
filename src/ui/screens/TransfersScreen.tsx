import { useState } from 'react';
import { formatMoney, formatWage, playerClub } from '../../game/engine';
import { initials } from '../../game/players';
import { ALL_POSITIONS } from '../../game/positions';
import {
  assignScout, band, bandMid, bandText, clubLabel, filterCount, potentialText, regionCost, regionName, regions, searchWeeks, toggleShortlist,
  unassignScout, visiblePlayers,
} from '../../game/scouting';
import { staffOf } from '../../game/staff';
import {
  acceptBid, askingPrice, counterBid, freeAgents, LISTED_PRICE, managerWishlist, ownListed, playerValue, refusesToTalk, rejectBid, setListed, transferListed,
  underEmbargo, wageDemand, windowOpen, windowText,
} from '../../game/transfers';
import type { GameState, Player, Position, ScoutFilters } from '../../game/types';
import { Avatar, Card, Sheet, Stars } from '../common';
import { Flag } from '../Flag';
import type { ScreenProps } from '../GameShell';
import { Negotiation } from '../transfers/Negotiation';

type View = 'market' | 'scouts' | 'offers' | 'history';

const GREY_KIT = { primary: '#64748b', secondary: '#e2e8f0' };

export function TransfersScreen({ g, update }: ScreenProps) {
  const [view, setView] = useState<View>('market');
  const open = windowOpen(g);
  const embargo = underEmbargo(g);
  return (
    <div className="stack">
      <div className={`window-banner ${embargo ? 'embargo' : open ? '' : 'closed'}`}>{embargo ? 'Transfer embargo: you can sell but not buy' : windowText(g)}</div>
      <div className="segmented">
        {(['market', 'scouts', 'offers', 'history'] as View[]).map((v) => (
          <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
            {v === 'market' ? 'Market' : v === 'scouts' ? 'Scouts' : v === 'offers' ? `Selling${g.incomingBids.length ? ` (${g.incomingBids.length})` : ''}` : 'History'}
          </button>
        ))}
      </div>
      {view === 'market' && <Market g={g} update={update} />}
      {view === 'scouts' && <Scouts g={g} update={update} />}
      {view === 'offers' && <Offers g={g} update={update} />}
      {view === 'history' && <History g={g} />}
    </div>
  );
}

function Market({ g, update }: ScreenProps) {
  const [position, setPosition] = useState<Position | ''>('');
  const [region, setRegion] = useState('');
  const [shortlistOnly, setShortlistOnly] = useState(false);
  const [showStars, setShowStars] = useState(false);
  const [source, setSource] = useState<'scouted' | 'list'>('scouted');
  const [listKind, setListKind] = useState<'all' | 'listed' | 'free'>('all');
  const [selected, setSelected] = useState<Player | null>(null);
  const wishes = managerWishlist(g);
  const shortlist = new Set(g.scouting.shortlist);

  const pool =
    source === 'scouted'
      ? visiblePlayers(g)
      : [...(listKind === 'free' ? [] : transferListed(g)), ...(listKind === 'listed' ? [] : freeAgents(g))];
  const list = pool
    .filter((p) => !position || p.positions.includes(position))
    .filter((p) => !region || p.region === region)
    .filter((p) => !shortlistOnly || shortlist.has(p.id))
    .filter((p) => showStars || shortlist.has(p.id) || !refusesToTalk(g, p))
    .map((p) => ({ p, b: band(g, p) }))
    .sort((a, b) => Number(shortlist.has(b.p.id)) - Number(shortlist.has(a.p.id)) || bandMid(b.b) - bandMid(a.b))
    .slice(0, 80);

  return (
    <>
      <div className="segmented">
        <button className={source === 'scouted' ? 'on' : ''} onClick={() => setSource('scouted')}>
          Scouted
        </button>
        <button className={source === 'list' ? 'on' : ''} onClick={() => setSource('list')}>
          Transfer list <small>{transferListed(g).length} listed · {freeAgents(g).length} free</small>
        </button>
      </div>
      {source === 'list' && (
        <>
          <div className="segmented">
            {(['all', 'listed', 'free'] as const).map((k) => (
              <button key={k} className={listKind === k ? 'on' : ''} onClick={() => setListKind(k)}>
                {k === 'all' ? 'Everyone' : k === 'listed' ? 'Listed' : 'Free agents'}
              </button>
            ))}
          </div>
          <div className="muted small">
            Players their clubs want to sell, at lower prices, and free agents who cost no fee. Ratings are rough guesses until you shortlist a player: your scouts then watch
            them every week and the bands narrow.
          </div>
        </>
      )}
      {wishes.length > 0 && (
        <Card title={`${g.managers[playerClub(g).managerId].name} wants`}>
          {wishes.map((w) => (
            <button key={w.position} className="wish" style={{ width: '100%', background: 'none', border: 0, textAlign: 'left' }} onClick={() => setPosition(w.position)}>
              <span className="wish-pos">{w.position}</span>
              <span>
                <b>Rated {w.minRating}+</b>
                <div className="muted small">{w.reason}</div>
              </span>
            </button>
          ))}
          <div className="muted small">Tap a need to filter the market. You don't have to follow it.</div>
        </Card>
      )}
      <div className="filters">
        <select value={position} onChange={(e) => setPosition(e.target.value as Position | '')} aria-label="Position">
          <option value="">All positions</option>
          {ALL_POSITIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region">
          <option value="">All regions</option>
          {regions(g).map((r) => (
            <option key={r} value={r}>
              {regionName(r)}
            </option>
          ))}
        </select>
      </div>
      <label className="row small">
        <input type="checkbox" checked={shortlistOnly} onChange={(e) => setShortlistOnly(e.target.checked)} style={{ width: 22, height: 22 }} />
        Shortlist only ({g.scouting.shortlist.length})
      </label>
      <label className="row small">
        <input type="checkbox" checked={showStars} onChange={(e) => setShowStars(e.target.checked)} style={{ width: 22, height: 22 }} />
        Also show stars who won't join you yet
      </label>
      {list.length === 0 && <div className="notice">No players here yet. Your scouts send names every week or two; famous players always show up.</div>}
      <div className="desk-grid rows">
        {list.map(({ p, b }) => (
          <button key={p.id} className="market-row" onClick={() => setSelected(p)}>
            <Avatar text={initials(p)} kit={p.clubId > 0 ? g.clubs[p.clubId].kit : GREY_KIT} size={40} />
            <div className="pr-main">
              <div className="pr-name">
                {shortlist.has(p.id) && '★ '}
                {p.firstName} {p.lastName}
                {p.listed && <span className="tag listed">Listed</span>}
              </div>
              <div className="pr-sub">
                {p.positions.join(' · ')} · {p.age} · {clubLabel(g, p)}
              </div>
              <div className="market-fee">{askingPrice(g, p) ? `Asking ${formatMoney(g, askingPrice(g, p))}` : 'Free transfer'}</div>
            </div>
            <div className="bands">
              <span className="band-pill">{bandText(b)}</span>
              <span className="pot-pill" title="Potential">
                pot {potentialText(b)}
              </span>
            </div>
          </button>
        ))}
      </div>
      {selected && <MarketPlayer g={g} p={selected} update={update} onClose={() => setSelected(null)} />}
    </>
  );
}

function MarketPlayer({ g, p, update, onClose }: { g: GameState; p: Player; update: () => void; onClose: () => void }) {
  const [talking, setTalking] = useState(false);
  const b = band(g, p);
  const known = g.scouting.known[p.id];
  const listed = g.scouting.shortlist.includes(p.id);
  const refuse = refusesToTalk(g, p);
  const ask = askingPrice(g, p);

  if (talking)
    return (
      <Negotiation
        g={g}
        p={p}
        onClose={() => {
          setTalking(false);
          update();
        }}
        onDone={() => {
          update();
          onClose();
        }}
      />
    );

  return (
    <Sheet title={`${p.firstName} ${p.lastName}`} onClose={onClose}>
      <div className="player-head">
        <Avatar text={initials(p)} kit={p.clubId > 0 ? g.clubs[p.clubId].kit : GREY_KIT} size={64} />
        <div>
          <div className="chips">
            <span className="chip">{p.positions.join(' · ')}</span>
            <span className="chip">Age {p.age}</span>
            <span className="chip">
              <Flag nation={p.nationality} width={18} /> {p.nationality === 'RoW' ? 'Rest of world' : regionName(p.nationality)}
            </span>
          </div>
          <div className="chips">
            <span className="chip">{p.personality}</span>
          </div>
        </div>
      </div>
      <Card>
        <div className="kv">
          <span>Rating</span>
          <b>{bandText(b)}</b>
        </div>
        <div className="kv">
          <span>Potential</span>
          <b>{potentialText(b)}</b>
        </div>
        <div className="kv">
          <span>Club</span>
          <b>{clubLabel(g, p)}</b>
        </div>
        <div className="kv">
          <span>Contract</span>
          <b>{p.contractYears > 0 ? `${p.contractYears} year${p.contractYears > 1 ? 's' : ''} left` : 'None'}</b>
        </div>
        <div className="kv">
          <span>Asking price</span>
          <b>
            {ask ? formatMoney(g, ask) : 'Free'}
            {p.listed && ' (transfer listed)'}
          </b>
        </div>
        <div className="kv">
          <span>Likely wage demand</span>
          <b>{formatWage(g, wageDemand(g, p))}</b>
        </div>
        <div className="muted small">
          {known
            ? `Scouted ${known.stars}★, watched for ${known.weeksWatched} week${known.weeksWatched === 1 ? '' : 's'}. ${
                p.listed || (p.clubId === 0 && !p.abroadClub)
                  ? 'Shortlist them and any scout can watch them to narrow the bands.'
                  : 'Shortlist players in a region your scouts cover to narrow the bands.'
              }`
            : p.listed || (p.clubId === 0 && !p.abroadClub)
              ? 'Nobody at the club has watched them yet. Shortlist them and your scouts will.'
              : 'A well-known name, but nobody at the club has watched them closely.'}
        </div>
      </Card>
      <button
        className="btn big"
        onClick={() => {
          toggleShortlist(g, p.id);
          update();
        }}
      >
        {listed ? '★ Remove from shortlist' : '☆ Add to shortlist'}
      </button>
      {refuse ? (
        <div className="notice">{refuse}</div>
      ) : !windowOpen(g) ? (
        <div className="notice">{windowText(g)}.</div>
      ) : underEmbargo(g) ? (
        <div className="notice bad">You are under a transfer embargo.</div>
      ) : (
        <button className="btn primary big" onClick={() => setTalking(true)}>
          {ask ? 'Make an offer' : 'Offer a contract'}
        </button>
      )}
    </Sheet>
  );
}

function Scouts({ g, update }: ScreenProps) {
  const scouts = staffOf(g, 'Scout');
  const [editing, setEditing] = useState<number | null>(null);
  return (
    <>
      {scouts.length === 0 && <div className="notice">You have no scouts. Hire one from the Club tab under Staff.</div>}
      <div className="desk-grid">
        {scouts.map((s) => {
          const a = g.scouting.assignments.find((x) => x.scoutId === s.id);
          return (
            <Card key={s.id}>
              <div className="staff-row">
                <div className="staff-main">
                  <div className="staff-name">{s.name}</div>
                  <div className="staff-sub">
                    <Stars n={s.stars} /> · {formatWage(g, s.wage)}
                  </div>
                </div>
                <button className="btn small" onClick={() => setEditing(s.id)}>
                  {a ? 'Change' : 'Assign'}
                </button>
              </div>
              {a ? (
                <div className="small">
                  Watching <b>{regionName(a.region)}</b>
                  {filterCount(a.filters) > 0 && ` for ${describeFilters(g, a.filters)}`}. Next report in {a.weeksLeft} week{a.weeksLeft === 1 ? '' : 's'}. Costs{' '}
                  {formatMoney(g, regionCost(g, a.region))} a week.
                </div>
              ) : (
                <div className="muted small">Not assigned. Assign a region to start finding players.</div>
              )}
            </Card>
          );
        })}
      </div>
      <p className="fineprint">Each search filter adds a week before the scout reports. Better scouts send more names and narrower rating bands.</p>
      {editing !== null && (
        <AssignSheet
          g={g}
          scoutId={editing}
          onClose={() => setEditing(null)}
          onSave={() => {
            setEditing(null);
            update();
          }}
        />
      )}
    </>
  );
}

function describeFilters(g: GameState, f: ScoutFilters): string {
  const parts: string[] = [];
  if (f.position) parts.push(f.position);
  if (f.maxAge !== undefined) parts.push(`age ${f.maxAge} or under`);
  if (f.minRating !== undefined) parts.push(`rated ${f.minRating}+`);
  if (f.maxFee !== undefined) parts.push(`up to ${formatMoney(g, f.maxFee)}`);
  return parts.join(', ');
}

function AssignSheet({ g, scoutId, onClose, onSave }: { g: GameState; scoutId: number; onClose: () => void; onSave: () => void }) {
  const current = g.scouting.assignments.find((a) => a.scoutId === scoutId);
  const [region, setRegion] = useState(current?.region ?? g.nation);
  const [position, setPosition] = useState<string>(current?.filters.position ?? '');
  const [maxAge, setMaxAge] = useState<string>(current?.filters.maxAge?.toString() ?? '');
  const [minRating, setMinRating] = useState<string>(current?.filters.minRating?.toString() ?? '');
  const [maxFee, setMaxFee] = useState<string>(current?.filters.maxFee?.toString() ?? '');
  const filters: ScoutFilters = {
    position: (position || undefined) as Position | undefined,
    maxAge: maxAge ? Number(maxAge) : undefined,
    minRating: minRating ? Number(minRating) : undefined,
    maxFee: maxFee ? Number(maxFee) : undefined,
  };
  return (
    <Sheet title="Scout assignment" onClose={onClose}>
      <div className="field">
        <span>Region</span>
        <select className="select" value={region} onChange={(e) => setRegion(e.target.value)}>
          {regions(g).map((r) => (
            <option key={r} value={r}>
              {regionName(r)} · {formatMoney(g, regionCost(g, r))}/wk
            </option>
          ))}
        </select>
      </div>
      <div className="filters">
        <select value={position} onChange={(e) => setPosition(e.target.value)} aria-label="Position filter">
          <option value="">Any position</option>
          {ALL_POSITIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select value={maxAge} onChange={(e) => setMaxAge(e.target.value)} aria-label="Age filter">
          <option value="">Any age</option>
          {[19, 21, 23, 25, 28, 31].map((a) => (
            <option key={a} value={a}>
              {a} or under
            </option>
          ))}
        </select>
        <select value={minRating} onChange={(e) => setMinRating(e.target.value)} aria-label="Rating filter">
          <option value="">Any rating</option>
          {[40, 45, 50, 55, 60, 65, 70, 75].map((r) => (
            <option key={r} value={r}>
              Rated {r}+
            </option>
          ))}
        </select>
        <select value={maxFee} onChange={(e) => setMaxFee(e.target.value)} aria-label="Fee filter">
          <option value="">Any fee</option>
          {[0, 25_000, 100_000, 250_000, 1_000_000, 5_000_000, 20_000_000].map((f) => (
            <option key={f} value={f}>
              {f === 0 ? 'Free only' : `Up to ${formatMoney(g, f)}`}
            </option>
          ))}
        </select>
      </div>
      <div className="muted small">First report in {searchWeeks(filters)} week{searchWeeks(filters) > 1 ? 's' : ''}.</div>
      <button
        className="btn primary big"
        onClick={() => {
          assignScout(g, scoutId, region, filters);
          onSave();
        }}
      >
        Send scout
      </button>
      {current && (
        <button
          className="btn big"
          onClick={() => {
            unassignScout(g, scoutId);
            onSave();
          }}
        >
          Bring scout home (no cost)
        </button>
      )}
    </Sheet>
  );
}

function Offers({ g, update }: ScreenProps) {
  const [msg, setMsg] = useState<string | null>(null);
  const open = windowOpen(g);
  return (
    <>
      {msg && <div className="talk-msg">{msg}</div>}
      <OwnList g={g} update={update} />
      <h2 className="section-title">Bids</h2>
      {g.incomingBids.length === 0 && (
        <div className="notice">
          No bids for your players right now. Clubs bid while the window is open, mostly for listed players and those who stand out at your level.
        </div>
      )}
      <div className="desk-grid">
        {[...g.incomingBids].sort((a, b) => a.playerId - b.playerId || b.fee - a.fee).map((bid) => {
          const p = g.players[bid.playerId];
          if (!p) return null;
          const counter = Math.round((bid.fee * 1.12) / 1000) * 1000;
          return (
            <Card key={bid.id}>
              <div className="staff-row">
                <Avatar text={initials(p)} kit={playerClub(g).kit} size={40} />
                <div className="staff-main">
                  <div className="staff-name">
                    {p.firstName} {p.lastName}
                    {p.listed && <span className="tag listed">Listed</span>}
                  </div>
                  <div className="staff-sub">
                    {bid.fromName} offer <b>{formatMoney(g, bid.fee)}</b> · until week {bid.expiresWeek}
                  </div>
                  <div className="staff-sub">
                    Value {formatMoney(g, playerValue(p))} · {p.positions[0]}, {p.age}, rated {Math.round(p.rating)}
                  </div>
                </div>
              </div>
              <div className="btn-row">
                <button
                  className="btn small primary"
                  disabled={!open}
                  onClick={() => {
                    setMsg(acceptBid(g, bid.id) ?? `${p.lastName} has been sold.`);
                    update();
                  }}
                >
                  Accept
                </button>
                {!bid.countered && (
                  <button
                    className="btn small"
                    onClick={() => {
                      setMsg(counterBid(g, bid.id, counter));
                      update();
                    }}
                  >
                    Ask {formatMoney(g, counter)}
                  </button>
                )}
                <button
                  className="btn small"
                  onClick={() => {
                    rejectBid(g, bid.id);
                    setMsg(`You turned down ${bid.fromName}.`);
                    update();
                  }}
                >
                  Reject
                </button>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}

/** Your players on the transfer list, with a way to take them off. */
function OwnList({ g, update }: ScreenProps) {
  const listed = ownListed(g).sort((a, b) => b.rating - a.rating);
  return (
    <>
      <h2 className="section-title">Your transfer list</h2>
      {listed.length === 0 ? (
        <div className="notice">
          None of your players are listed. Open a player in Squad and tap <b>List for sale</b> to put him up for sale. Listed players draw more bids, at around{' '}
          {Math.round(LISTED_PRICE * 100)}% of their value.
        </div>
      ) : (
        <Card>
          {listed.map((p) => {
            const bids = g.incomingBids.filter((b) => b.playerId === p.id).length;
            return (
              <div key={p.id} className="staff-row">
                <Avatar text={initials(p)} kit={playerClub(g).kit} size={36} />
                <div className="staff-main">
                  <div className="staff-name">
                    {p.firstName} {p.lastName}
                  </div>
                  <div className="staff-sub">
                    {p.positions[0]}, {p.age} · asking ~{formatMoney(g, Math.round(playerValue(p) * LISTED_PRICE))} · {bids ? `${bids} bid${bids > 1 ? 's' : ''}` : 'no bids yet'}
                  </div>
                </div>
                <button
                  className="btn small"
                  onClick={() => {
                    setListed(g, p.id, false);
                    update();
                  }}
                >
                  Unlist
                </button>
              </div>
            );
          })}
        </Card>
      )}
    </>
  );
}

function History({ g }: { g: GameState }) {
  if (g.transferLog.length === 0) return <div className="notice">No transfers yet.</div>;
  return (
    <Card>
      {g.transferLog.slice(0, 40).map((t, i) => (
        <div key={i} className="staff-row">
          <span className={`tag ${t.direction === 'in' ? 'good' : 'bad'}`}>{t.direction === 'in' ? 'IN' : 'OUT'}</span>
          <div className="staff-main">
            <div className="staff-name">{t.playerName}</div>
            <div className="staff-sub">
              {t.direction === 'in' ? `from ${t.fromName}` : `to ${t.toName}`} · {t.season}/{String(t.season + 1).slice(2)}
            </div>
          </div>
          <b>{t.fee ? formatMoney(g, t.fee) : 'Free'}</b>
        </div>
      ))}
    </Card>
  );
}
