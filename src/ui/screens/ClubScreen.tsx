import { useState } from 'react';
import { formatMoney, nextPlayerFixture, playerClub, playerGroup } from '../../game/engine';
import { defaultTicketPrice, expectedAttendance, seasonTicketHolders } from '../../game/finance';
import type { Currency, WagePeriod } from '../../game/types';
import { Bar, Card } from '../common';
import type { ScreenProps } from '../GameShell';
import { ManagerCard } from './ManagerCard';
import { SponsorsCard } from './SponsorsCard';
import { StadiumCard } from './StadiumCard';
import { StaffCard } from './StaffCard';

type Section = 'stadium' | 'sponsors' | 'people' | 'more';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'stadium', label: 'Stadium' },
  { id: 'sponsors', label: 'Sponsors' },
  { id: 'people', label: 'People' },
  { id: 'more', label: 'Tickets' },
];

export function ClubScreen({ g, update }: ScreenProps) {
  const [section, setSection] = useState<Section>('stadium');
  return (
    <div className="stack">
      <div className="segmented">
        {SECTIONS.map((x) => (
          <button key={x.id} className={section === x.id ? 'on' : ''} onClick={() => setSection(x.id)}>
            {x.label}
            {x.id === 'sponsors' && g.sponsorOffers.length > 0 && <small>offers</small>}
          </button>
        ))}
      </div>
      <div className="desk-grid">
        {section === 'stadium' && <StadiumCard g={g} update={update} />}
        {section === 'sponsors' && <SponsorsCard g={g} update={update} />}
        {section === 'people' && (
          <>
            <ManagerCard g={g} update={update} />
            <StaffCard g={g} update={update} />
          </>
        )}
        {section === 'more' && <TicketsAndSettings g={g} update={update} />}
      </div>
    </div>
  );
}

function TicketsAndSettings({ g, update }: ScreenProps) {
  const club = playerClub(g);
  const group = playerGroup(g);
  const [price, setPrice] = useState(club.finances.ticketPrice);
  const def = defaultTicketPrice(group.tier);
  const next = nextPlayerFixture(g);
  const nextHome = g.phase === 'season' ? group.fixtures.filter((f) => !f.played && f.home === club.id).sort((a, b) => a.week - b.week)[0] : undefined;
  const opp = nextHome ? g.clubs[nextHome.away] : undefined;
  const preview = expectedAttendance(club, group.tier, opp?.reputation ?? 40, price);
  const holders = seasonTicketHolders(club);
  const walkUp = Math.max(0, preview - holders);
  const max = Math.max(def * 3, 20);

  const savePrice = (v: number) => {
    setPrice(v);
    club.finances.ticketPrice = v;
    update();
  };

  return (
    <>
      <Card title="Matchday ticket price">
        <div className="price-row">
          <button className="step-btn" onClick={() => savePrice(Math.max(1, price - 1))} aria-label="Lower price">
            −
          </button>
          <div className="price">{formatMoney(g, price)}</div>
          <button className="step-btn" onClick={() => savePrice(Math.min(max, price + 1))} aria-label="Raise price">
            +
          </button>
        </div>
        <input type="range" min={1} max={max} value={price} onChange={(e) => savePrice(Number(e.target.value))} className="range" />
        <div className="muted small">Usual price at this level: {formatMoney(g, def)}</div>
        <div className="preview">
          {opp ? (
            <>
              Next home match v {opp.shortName}: about <b>{preview.toLocaleString()}</b> fans, so {walkUp.toLocaleString()} paying on the day for{' '}
              <b>{formatMoney(g, walkUp * price)}</b>.
            </>
          ) : (
            'No home match left this season.'
          )}
        </div>
        {next && price > def * 1.3 && <div className="notice bad small">Fans think this is too expensive and their mood will drop each week.</div>}
      </Card>

      <Card title="Standing">
        <div className="meter-row">
          <span>Reputation {club.reputation}</span>
          <Bar value={club.reputation} color="var(--kit1)" />
        </div>
        <div className="meter-row">
          <span>Board trust</span>
          <Bar value={g.boardTrust} />
        </div>
        <div className="meter-row">
          <span>Fan mood</span>
          <Bar value={club.fanMood} />
        </div>
      </Card>

      <Card title="Settings">
        <div className="field">
          <span>Currency</span>
          <div className="segmented">
            {(['€', '£', '$'] as Currency[]).map((c) => (
              <button
                key={c}
                className={g.settings.currency === c ? 'on' : ''}
                onClick={() => {
                  g.settings.currency = c;
                  update();
                }}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span>Show wages per</span>
          <div className="segmented">
            {(['week', 'month', 'year'] as WagePeriod[]).map((w) => (
              <button
                key={w}
                className={g.settings.wagePeriod === w ? 'on' : ''}
                onClick={() => {
                  g.settings.wagePeriod = w;
                  update();
                }}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
      </Card>
    </>
  );
}
