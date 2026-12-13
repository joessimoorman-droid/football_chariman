import { formatMoney, formatWage } from '../../game/engine';
import { acceptSponsor, SLOTS, sponsorIncome } from '../../game/money';
import { Card } from '../common';
import type { ScreenProps } from '../GameShell';

function seasonsText(n: number): string {
  return n === 1 ? 'this season' : `${n} seasons`;
}

export function SponsorsCard({ g, update }: ScreenProps) {
  return (
    <>
      <Card title="Sponsors">
        <p className="muted small">
          One company per slot. Short deals pay more each week; long deals lock the money in even if you go down. Deals with a promotion bonus pay extra if you go up. The naming
          sponsor renames your ground.
        </p>
        {SLOTS.map((slot) => {
          const d = g.sponsors.find((x) => x.slot === slot);
          return (
            <div key={slot} className="kv">
              <span>{slot}</span>
              <b>{d ? `${d.company}, ${formatWage(g, d.perWeek)} (${seasonsText(d.seasons)} left)` : <span className="muted">empty</span>}</b>
            </div>
          );
        })}
        <div className="kv">
          <span>Total</span>
          <b>{formatWage(g, sponsorIncome(g))}</b>
        </div>
      </Card>

      {SLOTS.map((slot) => {
        const offers = g.sponsorOffers.filter((o) => o.slot === slot);
        if (!offers.length) return null;
        return (
          <Card key={slot} title={`Offers: ${slot}`}>
            {offers.map((o) => (
              <div key={o.id} className="staff-row">
                <div className="staff-main">
                  <div className="staff-name">{o.company}</div>
                  <div className="staff-sub">
                    <b>{formatWage(g, o.perWeek)}</b> for {seasonsText(o.seasons)}
                  </div>
                  {o.promotionBonusPct && <div className="staff-sub">+ {formatMoney(g, Math.round(o.perWeek * 44 * (o.promotionBonusPct / 100)))} if you're promoted</div>}
                </div>
                <button
                  className="btn small primary"
                  onClick={() => {
                    acceptSponsor(g, o.id);
                    update();
                  }}
                >
                  Sign
                </button>
              </div>
            ))}
          </Card>
        );
      })}
      {g.sponsorOffers.length === 0 && <p className="muted small">Every slot is filled. New offers arrive when a deal ends.</p>}
    </>
  );
}
