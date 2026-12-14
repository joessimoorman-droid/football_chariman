import { deadlineDayActive, deadlineDiscount, DEADLINE_HOURS, endDeadlineDay, hourLabel, playDeadlineHour, skipDeadlineDay, startDeadlineDay } from '../../game/deadline';
import type { GameState } from '../../game/types';
import { Card, Sheet } from '../common';
import type { Tab } from '../GameShell';

export type DeadlineChoice = 'skip' | 'take';

/** Asked when the chairman moves on from the last week of a window. Closing it without a choice passes no choice. */
export function DeadlinePrompt({ g, update, onClose }: { g: GameState; update: () => void; onClose: (choice?: DeadlineChoice) => void }) {
  const listed = Object.values(g.players).filter((p) => p.clubId === g.playerClubId && p.listed).length;
  return (
    <Sheet title="⏰ Transfer deadline day" onClose={() => onClose()} className="popup">
      <p>
        The window shuts after this week. Do you want to take part in deadline day? You get {DEADLINE_HOURS} hours, one turn each, to finish your business before the 23:00
        deadline.
      </p>
      <ul className="deadline-points">
        <li>Clubs that left it late bid for your players, and they pay more as the deadline gets closer.</li>
        <li>Clubs drop the price of their listed players hour by hour.</li>
        <li>You can buy, sell and answer bids in the Transfers tab between hours.</li>
        <li>Bids you haven't answered by 23:00 lapse.</li>
      </ul>
      {listed > 0 && (
        <p className="muted small">
          You have {listed} player{listed === 1 ? '' : 's'} on the transfer list. Deadline day is a good chance to move {listed === 1 ? 'him' : 'them'} on.
        </p>
      )}
      <div className="popup-actions">
        <button
          className="btn"
          onClick={() => {
            skipDeadlineDay(g);
            update();
            onClose('skip');
          }}
        >
          Skip it
        </button>
        <button
          className="btn primary"
          onClick={() => {
            startDeadlineDay(g);
            update();
            onClose('take');
          }}
        >
          Take part
        </button>
      </div>
    </Sheet>
  );
}

/** The clock, on every tab while deadline day runs. */
export function DeadlineBar({ g, update, goTo }: { g: GameState; update: () => void; goTo: (t: Tab) => void }) {
  const d = deadlineDayActive(g);
  if (!d) return null;
  const left = DEADLINE_HOURS - d.hour;
  return (
    <div className="deadline-bar" role="status">
      <button className="deadline-clock" onClick={() => goTo('home')}>
        <span className="deadline-time">⏰ {hourLabel(d.hour)}</span>
        <span className="deadline-left">
          Deadline day · {left} hour{left === 1 ? '' : 's'} left
        </span>
      </button>
      <button
        className="btn small primary"
        onClick={() => {
          playDeadlineHour(g);
          update();
        }}
      >
        Next hour ▸
      </button>
    </div>
  );
}

/** The deadline day feed on the home screen. */
export function DeadlineCard({ g, update, goTo }: { g: GameState; update: () => void; goTo: (t: Tab) => void }) {
  const d = deadlineDayActive(g);
  if (!d) return null;
  const off = Math.round(deadlineDiscount(g) * 100);
  return (
    <Card className="deadline-card">
      <div className="row-between">
        <b>Transfer deadline day</b>
        <span className="deadline-time">{hourLabel(d.hour)}</span>
      </div>
      <div className="deadline-track" aria-label={`${d.hour} of ${DEADLINE_HOURS} hours gone`}>
        {Array.from({ length: DEADLINE_HOURS }, (_, i) => (
          <span key={i} className={i < d.hour ? 'gone' : ''} />
        ))}
      </div>
      <div className="muted small">
        {off > 0 ? `Listed players elsewhere now cost ${off}% less. ` : ''}
        {g.incomingBids.length ? `${g.incomingBids.length} bid${g.incomingBids.length === 1 ? '' : 's'} waiting for an answer.` : 'No bids waiting.'}
      </div>
      <div className="deadline-log">
        {d.log.slice(0, 8).map((l, i) => (
          <div key={i} className={`deadline-line ${l.tone}`}>
            <span className="deadline-at">{hourLabel(l.hour)}</span> {l.text}
          </div>
        ))}
      </div>
      <div className="row-actions">
        <button className="btn small" onClick={() => goTo('transfers')}>
          Go to Transfers
        </button>
        <button
          className="btn small primary"
          onClick={() => {
            playDeadlineHour(g);
            update();
          }}
        >
          Next hour ▸
        </button>
        <button
          className="btn small ghost"
          onClick={() => {
            endDeadlineDay(g);
            update();
          }}
        >
          I'm done
        </button>
      </div>
    </Card>
  );
}
