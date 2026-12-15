import { useMemo, useState } from 'react';
import { formatWage } from '../../game/engine';
import {
  cannotLoan, endLoan, roleAt, loanedOut, loanLengths, loanOffers, loanOut, matchSharpness, returnText, type LoanOffer, type LoanRole,
} from '../../game/loanOut';
import { initials } from '../../game/players';
import { Negotiation } from '../transfers/Negotiation';
import type { GameState, Player } from '../../game/types';
import { Avatar, Card, RatingPill, Sheet } from '../common';
import { PlayerTable, type Column } from '../table/PlayerTable';
import { ageCol, bandCache, nameCol, posCol, potCol } from '../table/columns';

const GREY_KIT = { primary: '#64748b', secondary: '#e2e8f0' };

const ROLE_TEXT: Record<LoanRole, string> = {
  Starter: 'Starts most weeks',
  Rotation: 'In and out of the side',
  'Squad player': 'Some games',
  Bench: 'Mostly on the bench',
};

function Stars({ level }: { level: number }) {
  return <span className="muted small">Training {level}/10</span>;
}

/** Pick a club and a length for a loan. */
export function LoanSheet({ g, p, update, onClose, onDone }: { g: GameState; p: Player; update: () => void; onClose: () => void; onDone?: () => void }) {
  const lengths = loanLengths(g);
  const [lengthId, setLengthId] = useState(lengths[lengths.length - 1].id);
  const [msg, setMsg] = useState<string | null>(null);
  const blocked = cannotLoan(g, p);
  const offers = useMemo(() => (blocked ? [] : loanOffers(g, p)), [g, p, blocked]);
  const length = lengths.find((l) => l.id === lengthId) ?? lengths[0];

  const agree = (o: LoanOffer) => {
    const err = loanOut(g, p.id, o, length);
    if (err) {
      setMsg(err);
      return;
    }
    update();
    (onDone ?? onClose)();
  };

  return (
    <Sheet title={`Loan out ${p.firstName} ${p.lastName}`} onClose={onClose}>
      <div className="player-head">
        <Avatar text={initials(p)} kit={g.clubs[p.clubId].kit} size={56} />
        <div>
          <div className="chips">
            <span className="chip">{p.positions.join(' · ')}</span>
            <span className="chip">Age {p.age}</span>
            {p.academy && <span className="chip">Academy</span>}
          </div>
        </div>
        <RatingPill value={p.rating} />
      </div>
      <p className="muted small">
        Young players grow fastest when they play every week. On loan he plays for the host club and comes back when the loan ends. You can recall him at any time
        under Squad → Loans.
      </p>
      {blocked && <div className="notice bad">{blocked}</div>}
      {msg && <div className="notice bad">{msg}</div>}
      {!blocked && (
        <>
          {lengths.length > 1 && (
            <div className="segmented">
              {lengths.map((l) => (
                <button key={l.id} className={l.id === length.id ? 'on' : ''} onClick={() => setLengthId(l.id)}>
                  {l.label}
                </button>
              ))}
            </div>
          )}
          {lengths.length === 1 && <div className="muted small">Length: {length.label.toLowerCase()}.</div>}
          <h3>Clubs that want him</h3>
          <div className="stack-tight">
            {offers.map((o) => {
              const youPay = p.academy ? 0 : Math.round((p.wage * (100 - o.hostWagePct)) / 100);
              return (
                <Card key={`${o.clubId}-${o.clubName}`} className="loan-offer">
                  <div className="loan-offer-head">
                    <Avatar text={o.clubName.slice(0, 2).toUpperCase()} kit={o.clubId ? g.clubs[o.clubId].kit : GREY_KIT} size={36} />
                    <div className="pr-main">
                      <div className="pr-name">{o.clubName}</div>
                      <div className="pr-sub">
                        {o.leagueName} · <Stars level={o.training} />
                      </div>
                    </div>
                  </div>
                  <div className="chips">
                    <span className={`chip ${o.role === 'Starter' ? 'good-chip' : ''}`}>{ROLE_TEXT[o.role]}</span>
                    <span className="chip">They pay {o.hostWagePct}% of wages</span>
                  </div>
                  <div className="btn-row">
                    <span className="muted small">{p.academy ? 'No cost to you' : youPay > 0 ? `You still pay ${formatWage(g, youPay)}` : 'No wages for you to pay'}</span>
                    <button className="btn small primary" onClick={() => agree(o)}>
                      Agree loan
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}

function sharpnessText(p: Player): string {
  const s = matchSharpness(p);
  if (p.loan && p.loan.apps === 0 && s < 0.1) return 'No matches yet';
  if (s >= 0.8) return 'Playing every week';
  if (s >= 0.4) return 'Getting some games';
  return 'Barely playing';
}

/** Your players out on loan, and youngsters who could do with one. */
export function LoansView({ g, update, onLoan }: { g: GameState; update: () => void; onLoan: (p: Player) => void }) {
  const out = loanedOut(g);
  const [msg, setMsg] = useState<string | null>(null);
  const [renewing, setRenewing] = useState<Player | null>(null);
  const club = g.clubs[g.playerClubId];
  // Young players outside the manager's best XI: good loan candidates.
  const role = (p: Player) => (p.academy ? 'Academy' : roleAt(g, p, g.playerClubId));
  const candidates = Object.values(g.players)
    .filter((p) => p.clubId === g.playerClubId && !p.loan && p.age <= 23 && p.potential > p.rating + 3 && (p.academy || ['Squad player', 'Bench'].includes(role(p))))
    .sort((a, b) => a.age - b.age || b.rating - a.rating)
    .slice(0, 8);
  const academyTag = (p: Player) => p.academy && <span className="tag">Academy</span>;
  const loanChange = (p: Player) => Math.round(p.rating) - Math.round(p.loan!.startRating);
  const outColumns: Column[] = [
    nameCol((p) => (
      <>
        {academyTag(p)}
        {p.injuryWeeks > 0 && <span className="tag bad">✚ {p.injuryWeeks}w</span>}
      </>
    )),
    posCol,
    ageCol,
    {
      id: 'club',
      label: 'At',
      align: 'left',
      className: 'club-col',
      sort: (p) => p.loan!.clubName,
      render: (p) => {
        const loan = p.loan!;
        return (
          <span title={loan.clubId ? g.groups.find((x) => x.clubIds.includes(loan.clubId))?.name ?? `tier ${loan.tier}` : 'non-league'}>{loan.clubName}</span>
        );
      },
    },
    { id: 'apps', label: 'Apps', sort: (p) => p.loan!.apps, render: (p) => p.loan!.apps },
    { id: 'goals', label: 'Gls', title: 'Goals', sort: (p) => p.loan!.goals, render: (p) => p.loan!.goals },
    { id: 'ovr', label: 'Ovr', sort: (p) => p.rating, render: (p) => <RatingPill value={p.rating} /> },
    {
      id: 'change',
      label: '+/−',
      title: 'Rating change since the loan began',
      sort: loanChange,
      render: (p) => {
        const c = loanChange(p);
        return <span className={`delta ${c > 0 ? 'up' : c < 0 ? 'down' : ''}`}>{c > 0 ? `+${c}` : c < 0 ? `−${-c}` : '±0'}</span>;
      },
    },
    { id: 'sharp', label: 'Playing', align: 'left', sort: (p) => matchSharpness(p), render: (p) => <span className="muted">{sharpnessText(p)}</span> },
    { id: 'back', label: 'Returns', align: 'left', render: (p) => <span className="muted">{returnText(g, p.loan!)}</span> },
    {
      id: 'contract',
      label: 'Contract',
      align: 'left',
      sort: (p) => (p.academy ? 99 : p.contractYears),
      render: (p) =>
        p.academy ? (
          <span className="muted">Academy</span>
        ) : (
          <span className={p.contractYears <= 1 ? 'bad-text' : ''}>{p.contractYears <= 1 ? 'Ends this summer' : `${p.contractYears} yrs`}</span>
        ),
    },
    {
      id: 'act',
      label: '',
      render: (p) => (
        <>
          {!p.academy && (
            <button className="btn small ghost" onClick={() => setRenewing(p)}>
              New contract
            </button>
          )}
          <button
            className="btn small ghost"
            onClick={() => {
              endLoan(g, p.id, true);
              setMsg(`${p.firstName} ${p.lastName} is back at ${club.shortName}.`);
              update();
            }}
          >
            Recall
          </button>
        </>
      ),
    },
  ];
  if (renewing)
    return (
      <Negotiation
        g={g}
        p={renewing}
        renewal
        onClose={() => setRenewing(null)}
        onDone={() => {
          setRenewing(null);
          update();
        }}
      />
    );
  return (
    <>
      <Card title="Players out on loan">
        <p className="muted small">
          Players improve fastest with regular matches. Academy youngsters don't play matches, and nor do reserves who sit on the bench, so a loan to a club where they
          start can make them grow up to twice as fast. Loans are agreed while the transfer window is open.
        </p>
      </Card>
      {msg && <div className="talk-msg">{msg}</div>}
      <PlayerTable
        id="loans-out"
        players={out}
        columns={outColumns}
        defaultSort={{ id: 'age', desc: false }}
        nameFilter={false}
        positionFilter={false}
        empty="Nobody is out on loan."
      />
      {candidates.length > 0 && (
        <>
          <h2 className="section-title">Could do with a loan</h2>
          <div className="muted small">Young players with room to grow who are outside the manager's first choices. Tap one to find a loan.</div>
          <PlayerTable
            id="loan-candidates"
            players={candidates}
            columns={[
              nameCol(academyTag),
              posCol,
              ageCol,
              { id: 'ovr', label: 'Ovr', sort: (p) => p.rating, render: (p) => <RatingPill value={p.rating} /> },
              potCol(bandCache(g)),
              {
                id: 'role',
                label: 'Now',
                align: 'left',
                render: (p) => <span className="muted">{p.academy ? 'No first-team football' : role(p) === 'Bench' ? 'Mostly on the bench' : 'On the fringes'}</span>,
              },
            ]}
            defaultSort={{ id: 'age', desc: false }}
            onRowClick={onLoan}
            nameFilter={false}
            positionFilter={false}
          />
        </>
      )}
    </>
  );
}
