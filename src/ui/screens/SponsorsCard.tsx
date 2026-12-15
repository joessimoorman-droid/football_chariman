import { formatMoney, formatWage } from '../../game/engine';
import { acceptSponsor, legacyBonus, maxPayout, SLOTS, sponsorIncome, sponsorWeeksLeft, targetProgress } from '../../game/money';
import type { GameState, SponsorDeal } from '../../game/types';
import { Card } from '../common';
import type { ScreenProps } from '../GameShell';

function seasonsText(n: number): string {
  return n === 1 ? 'this season' : `${n} seasons`;
}

function dealTarget(g: GameState, d: SponsorDeal): string | null {
  if (d.target && d.bonus) {
    const progress = d.outcome === 'met' ? 'bonus paid' : d.outcome === 'missed' ? 'target missed' : targetProgress(g, d.target).toLowerCase();
    return `+${formatMoney(g, d.bonus)} if you ${d.target.label.charAt(0).toLowerCase()}${d.target.label.slice(1)} (${progress})`;
  }
  const legacy = legacyBonus(d);
  if (legacy) {
    const tier = g.groups.find((x) => x.clubIds.includes(g.playerClubId))?.tier;
    return `+${formatMoney(g, legacy)} if you ${tier === 1 ? 'win the league' : 'are promoted'}`;
  }
  return null;
}

export function SponsorsCard({ g, update }: ScreenProps) {
  const weeks = sponsorWeeksLeft(g);
  return (
    <>
      <Card title="Sponsors">
        <p className="muted small">
          One company per slot, for one season. Each deal pays money every week plus a bonus if you hit its target by the end of the season. Steady deals pay more each
          week; bolder ones pay less each week but a much bigger bonus. The naming sponsor renames your ground.
        </p>
        {SLOTS.map((slot) => {
          const d = g.sponsors.find((x) => x.slot === slot);
          const target = d && dealTarget(g, d);
          return (
            <div key={slot} className="kv">
              <span>{slot}</span>
              {d ? (
                <b>
                  {d.company}, {formatWage(g, d.perWeek)}
                  {d.seasons > 1 && ` (${seasonsText(d.seasons)} left)`}
                  {target && <div className="muted small">{target}</div>}
                </b>
              ) : (
                <b className="muted">empty</b>
              )}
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
                    <b>{formatWage(g, o.perWeek)}</b> {o.seasons > 1 ? `for ${seasonsText(o.seasons)}` : 'for the rest of the season'}
                  </div>
                  {o.target && o.bonus ? (
                    <div className="staff-sub">
                      Target: {o.target.label} <span style={{ whiteSpace: 'nowrap' }}>→ +{formatMoney(g, o.bonus)}</span>
                    </div>
                  ) : (
                    legacyBonus(o) > 0 && <div className="staff-sub">+ {formatMoney(g, legacyBonus(o))} if you're promoted</div>
                  )}
                  {o.target && (
                    <div className="staff-sub">
                      Max payout <b>{formatMoney(g, maxPayout(g, o))}</b>
                      <span className="muted"> ({formatMoney(g, o.perWeek * weeks)} guaranteed)</span>
                    </div>
                  )}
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
      {g.sponsorOffers.length === 0 && (
        <p className="muted small">{g.phase === 'season' ? 'Every slot is filled. New offers arrive when a deal ends.' : 'New offers arrive with next season’s targets when it starts.'}</p>
      )}
    </>
  );
}
