import { pushAlert } from './alerts';
import { Rng } from './rng';
import { DEADLINE_HOURS, deadlineBids, SUMMER_WINDOW_WEEKS, WINTER_WINDOW_WEEKS, windowOpen, winterStart } from './transfers';
import type { DeadlineDay, GameState } from './types';

export { DEADLINE_DISCOUNT, DEADLINE_HOURS, deadlineDiscount } from './transfers';

const keyOf = (state: GameState) => state.season * 100 + state.week;

/** This is the last week of an open window: the window shuts when it is played. */
export function lastWindowWeek(state: GameState): boolean {
  if (state.phase !== 'season' || !windowOpen(state)) return false;
  return state.week === SUMMER_WINDOW_WEEKS - 1 || state.week === winterStart(state) + WINTER_WINDOW_WEEKS - 1;
}

/** The chairman still has to say whether he takes part in this window's deadline day. */
export function deadlineDayDue(state: GameState): boolean {
  return lastWindowWeek(state) && state.deadline?.key !== keyOf(state);
}

/** Deadline day is running and has hours left: the week can't move on until it ends. */
export function deadlineDayActive(state: GameState): DeadlineDay | null {
  const d = state.deadline;
  return d && d.active && d.key === keyOf(state) ? d : null;
}

export function startDeadlineDay(state: GameState): void {
  state.deadline = { key: keyOf(state), hour: 0, active: true, log: [{ hour: 0, text: 'Deadline day is here. The window shuts at 23:00.', tone: 'neutral' }] };
}

export function skipDeadlineDay(state: GameState): void {
  state.deadline = { key: keyOf(state), hour: 0, active: false, log: [] };
}

/** Plays the next hour. Returns what happened in it. */
export function playDeadlineHour(state: GameState): string[] {
  const d = deadlineDayActive(state);
  if (!d) return [];
  const rng = new Rng(state.rngState);
  d.hour++;
  // The last turn takes the clock to the 23:00 deadline itself: no new bids arrive then.
  const lines = d.hour >= DEADLINE_HOURS ? [] : deadlineBids(state, rng, d.hour);
  state.rngState = rng.state;
  const quiet = d.hour === 1 ? 'The phones are on. Clubs are still weighing up their options.' : 'A quiet hour. No new bids.';
  const shown = lines.length ? lines : [quiet];
  for (const text of [...shown].reverse()) d.log.unshift({ hour: d.hour, text, tone: lines.length ? 'good' : 'neutral' });
  if (lines.length) pushAlert(state, 'bid', `Deadline day, ${hourLabel(d.hour)}`, `${lines.join(' ')} Answer in the Transfers tab before the window shuts.`, 'neutral');
  if (d.hour >= DEADLINE_HOURS) endDeadlineDay(state);
  return lines;
}

/** The deadline passes (at 23:00, or early when the chairman is done). Bids still on the table lapse. */
export function endDeadlineDay(state: GameState): void {
  const d = deadlineDayActive(state);
  if (!d) return;
  d.active = false;
  const lapsed = state.incomingBids.length;
  state.incomingBids = [];
  // Bid pop-ups that haven't been read yet would ask for an answer that can no longer be given.
  if (state.alerts?.length) state.alerts = state.alerts.filter((a) => a.kind !== 'bid');
  const tail = lapsed ? ` ${lapsed} unanswered bid${lapsed === 1 ? '' : 's'} lapsed.` : '';
  d.log.unshift({ hour: d.hour, text: `The deadline has passed.${tail}`, tone: 'neutral' });
}

/** Clock time after this many hours of deadline day, which runs from 11:00 to the 23:00 deadline. */
export function hourLabel(hour: number): string {
  return `${String(11 + hour).padStart(2, '0')}:00`;
}
