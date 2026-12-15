import { forcedSaleCandidate, weeksToForcedSale } from '../game/engine';
import { fullName } from '../game/players';
import { EMBARGO_AFTER_WEEKS } from '../game/transfers';
import type { GameState } from '../game/types';

const weeks = (n: number) => `${n} week${n === 1 ? '' : 's'}`;

/** How long the club has been in the red and what happens next, with the forced-sale countdown. */
export function OverdraftNotice({ g, onFix }: { g: GameState; onFix?: () => void }) {
  const w = g.overdraftWeeks;
  const toEmbargo = EMBARGO_AFTER_WEEKS - w;
  const toSale = weeksToForcedSale(g);
  const star = forcedSaleCandidate(g);
  return (
    <div className="notice bad">
      <b>{w > 0 ? `In the red for ${weeks(w)}.` : 'The balance is below zero.'}</b> You pay interest every week.{' '}
      {toEmbargo > 0
        ? `In ${weeks(toEmbargo)} more the league bans you from buying players.`
        : `You can't buy players until the balance is positive.`}{' '}
      <b>
        If it lasts {weeks(toSale)} more, the board sells {star ? fullName(star) : 'your most valuable player'} below their value.
      </b>
      {onFix && (
        <>
          {' '}
          <button className="btn small" onClick={onFix}>
            Fix finances
          </button>
        </>
      )}
    </div>
  );
}
