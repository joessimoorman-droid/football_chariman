import { useState } from 'react';
import { formatMoney, nextPlayerFixture, playerClub, playerGroup } from '../../game/engine';
import { defaultTicketPrice, expectedAttendance, seasonTicketHolders } from '../../game/finance';
import type { Currency, WagePeriod } from '../../game/types';
import { Bar, Card, Stat } from '../common';
import type { ScreenProps } from '../GameShell';
import { StaffCard } from './StaffCard';

export function ClubScreen({ g, update }: ScreenProps) {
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
    <div className="stack">
      <Card title="Stadium">
        <div className="grid-3">
          <Stat label="capacity" value={club.stadiumCapacity.toLocaleString()} />
          <Stat label="season tickets" value={holders.toLocaleString()} />
          <Stat label="fanbase" value={club.fanbase.toLocaleString()} />
        </div>
        <p className="muted small">Stand upgrades, kiosks, the club shop and VIP boxes arrive in a later update.</p>
      </Card>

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

      <StaffCard g={g} update={update} />

      <Card title="Facilities">
        <div className="meter-row">
          <span>Training ground {club.trainingGround}/10</span>
          <Bar value={club.trainingGround} max={10} color="var(--kit1)" />
        </div>
        <div className="meter-row">
          <span>Academy {club.academy}/10</span>
          <Bar value={club.academy} max={10} color="var(--kit1)" />
        </div>
        <p className="muted small">Training helps players grow each month. The academy sets the quality of the youth intake each summer.</p>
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
    </div>
  );
}
