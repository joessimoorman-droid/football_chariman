import type { GameAlert, GameState } from './types';

/** Queue a pop-up for the chairman. Shown on top of whatever screen is open. */
export function pushAlert(state: GameState, kind: GameAlert['kind'], title: string, body: string, tone: GameAlert['tone'] = 'neutral'): void {
  state.alerts ??= [];
  state.alerts.push({ id: state.nextId++, kind, title, body, tone, season: state.season, week: state.week });
  // Never let an unread queue grow without bound.
  if (state.alerts.length > 20) state.alerts = state.alerts.slice(-20);
}

export function clearAlerts(state: GameState): void {
  state.alerts = [];
}
