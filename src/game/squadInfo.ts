import { ATMOSPHERE_LABEL, BONDS_LABEL, playerChemistry, type ChemistryContext } from './chemistry';
import type { GameState, IncomingBid, Manager, Player, Position } from './types';

/** Whole rating points gained or lost since the season started. */
export function ratingChange(p: Player): number {
  return Math.round(p.rating) - Math.round(p.seasonStartRating ?? p.rating);
}

export type Mood = 'Happy' | 'Content' | 'Unhappy' | 'Very unhappy';

export function moodOf(p: Player): Mood {
  if (p.morale >= 70) return 'Happy';
  if (p.morale >= 50) return 'Content';
  if (p.morale >= 35) return 'Unhappy';
  return 'Very unhappy';
}

const SHORT_REASON: Record<string, string> = {
  'Personality fit with teammates': 'Clashes with teammates',
  'Relationship with the manager': "Doesn't get on with the manager",
  "Fit with the manager's formation": "Doesn't fit the formation",
  'Playing time compared with what they expect': 'Wants more playing time',
  'Wage compared with teammates of similar quality': 'Feels underpaid',
  'Shared language or nationality': 'Struggling to settle in',
  [ATMOSPHERE_LABEL]: 'Bad atmosphere in the dressing room',
  [BONDS_LABEL]: 'Feuding with a teammate',
};

/** The main thing bothering a player, if anything is. */
export function moodReason(p: Player, squad: Player[], manager: Manager | undefined, ctx: ChemistryContext = {}): string {
  if (p.transferRequest === 'refused') return 'Wants to leave, request refused';
  if (p.transferRequest === 'listed') return 'Asked to leave, on the list';
  const worst = playerChemistry(p, squad, manager, ctx).factors.reduce((a, b) => (b.value < a.value ? b : a));
  if (worst.value <= -2) return SHORT_REASON[worst.label] ?? worst.label;
  if (p.morale < 50) return 'Down after recent results';
  return 'No complaints';
}

/** The highest open bid for a player, if any. */
export function bidFor(state: GameState, playerId: number): IncomingBid | undefined {
  return state.incomingBids.filter((b) => b.playerId === playerId).sort((a, b) => b.fee - a.fee)[0];
}

/** Row on the pitch drawing, 0 = goalkeeper. */
export function pitchRow(slot: Position, formation: string): number {
  switch (slot) {
    case 'GK':
      return 0;
    case 'CB':
    case 'LB':
    case 'RB':
      return 1;
    case 'LWB':
    case 'RWB':
      return formation === '3-5-2' ? 2 : 1;
    case 'CDM':
    case 'CM':
    case 'LM':
    case 'RM':
      return 2;
    case 'CAM':
    case 'LW':
    case 'RW':
      return 3;
    default:
      return 4;
  }
}

/** Left-to-right order on the pitch drawing. */
export function pitchX(slot: Position): number {
  if (slot.startsWith('L')) return 0;
  if (slot.startsWith('R')) return 4;
  return 2;
}
