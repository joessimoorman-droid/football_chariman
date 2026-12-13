import type { NationId } from './types';

// League structures, simplified from design/league-structures-research.md.
// Tiers 1-4 follow each nation's real sizes and promotion numbers where they
// balance; tier 5 is always two regional groups whose winners go up, plus one
// playoff place. League names are fictional.

export interface PlayoffRule {
  /** League positions taking part, in every group of this tier. */
  from: number;
  to: number;
  /** How many promotion places the playoff decides. */
  winners: number;
  /** Legs for the rounds before the final. */
  legs: 1 | 2;
  /** Legs for the final. */
  finalLegs: 1 | 2;
}

export interface VsUpperRule {
  /** League position in the tier above that has to defend its place. */
  upperPos: number;
  /** Position in this tier that challenges it. Omit to use this tier's playoff winner. */
  lowerPos?: number;
  legs: 1 | 2;
}

export interface TierRule {
  tier: number;
  name: string;
  groupNames: string[]; // one entry per group; a single entry means one national division
  size: number; // clubs per group
  /** Clubs relegated directly from the whole tier (picked across groups). */
  down: number;
  /** Clubs promoted directly from each group. */
  upDirect: number;
  playoff?: PlayoffRule;
  vsUpper?: VsUpperRule;
}

export interface NationRule {
  id: NationId;
  name: string;
  adjective: string;
  language: string;
  /** Shift on top of the tier's base player quality. */
  strength: number;
  /** Multiplier on TV and sponsor money. */
  money: number;
  defaultCurrency: '€' | '£';
  tiers: TierRule[];
  cupName: string;
}

const t5 = (name: string, groupNames: [string, string], size: number): TierRule => ({
  tier: 5,
  name,
  groupNames,
  size,
  down: 0,
  upDirect: 1,
  playoff: { from: 2, to: 3, winners: 1, legs: 1, finalLegs: 1 },
});

export const NATIONS: Record<NationId, NationRule> = {
  ENG: {
    id: 'ENG', name: 'England', adjective: 'English', language: 'English', strength: 1, money: 1.3, defaultCurrency: '£',
    cupName: 'Association Challenge Cup',
    tiers: [
      { tier: 1, name: 'Premier Division', groupNames: [''], size: 20, down: 3, upDirect: 0 },
      { tier: 2, name: 'First Division', groupNames: [''], size: 24, down: 3, upDirect: 2, playoff: { from: 3, to: 6, winners: 1, legs: 2, finalLegs: 1 } },
      { tier: 3, name: 'Second Division', groupNames: [''], size: 24, down: 4, upDirect: 2, playoff: { from: 3, to: 6, winners: 1, legs: 2, finalLegs: 1 } },
      { tier: 4, name: 'Third Division', groupNames: [''], size: 24, down: 3, upDirect: 3, playoff: { from: 4, to: 7, winners: 1, legs: 2, finalLegs: 1 } },
      t5('Regional League', ['North', 'South'], 18),
    ],
  },
  ESP: {
    id: 'ESP', name: 'Spain', adjective: 'Spanish', language: 'Spanish', strength: 1, money: 1.0, defaultCurrency: '€',
    cupName: 'Copa Nacional',
    tiers: [
      { tier: 1, name: 'Primera Liga', groupNames: [''], size: 20, down: 3, upDirect: 0 },
      { tier: 2, name: 'Segunda Liga', groupNames: [''], size: 22, down: 4, upDirect: 2, playoff: { from: 3, to: 6, winners: 1, legs: 2, finalLegs: 2 } },
      { tier: 3, name: 'Liga Tercera', groupNames: ['Grupo I', 'Grupo II'], size: 20, down: 10, upDirect: 1, playoff: { from: 2, to: 5, winners: 2, legs: 2, finalLegs: 2 } },
      { tier: 4, name: 'Liga Cuarta', groupNames: ['Grupo 1', 'Grupo 2', 'Grupo 3', 'Grupo 4', 'Grupo 5'], size: 18, down: 3, upDirect: 1, playoff: { from: 2, to: 5, winners: 5, legs: 2, finalLegs: 2 } },
      t5('Liga Regional', ['Norte', 'Sur'], 18),
    ],
  },
  GER: {
    id: 'GER', name: 'Germany', adjective: 'German', language: 'German', strength: 1, money: 1.05, defaultCurrency: '€',
    cupName: 'Verbandspokal',
    tiers: [
      { tier: 1, name: 'Erste Liga', groupNames: [''], size: 18, down: 2, upDirect: 0 },
      { tier: 2, name: 'Zweite Liga', groupNames: [''], size: 18, down: 2, upDirect: 2, vsUpper: { upperPos: 16, lowerPos: 3, legs: 2 } },
      { tier: 3, name: 'Dritte Liga', groupNames: [''], size: 20, down: 5, upDirect: 2, vsUpper: { upperPos: 16, lowerPos: 3, legs: 2 } },
      { tier: 4, name: 'Landesliga', groupNames: ['Nord', 'Ost', 'Mitte', 'Süd', 'West'], size: 18, down: 3, upDirect: 1 },
      t5('Bezirksliga', ['Nord', 'Süd'], 18),
    ],
  },
  ITA: {
    id: 'ITA', name: 'Italy', adjective: 'Italian', language: 'Italian', strength: 1, money: 1.0, defaultCurrency: '€',
    cupName: 'Coppa Nazionale',
    tiers: [
      { tier: 1, name: 'Divisione Uno', groupNames: [''], size: 20, down: 3, upDirect: 0 },
      { tier: 2, name: 'Divisione Due', groupNames: [''], size: 20, down: 4, upDirect: 2, playoff: { from: 3, to: 8, winners: 1, legs: 2, finalLegs: 2 } },
      { tier: 3, name: 'Divisione Tre', groupNames: ['Girone A', 'Girone B', 'Girone C'], size: 20, down: 9, upDirect: 1, playoff: { from: 2, to: 5, winners: 1, legs: 2, finalLegs: 2 } },
      { tier: 4, name: 'Divisione Quattro', groupNames: ['Girone A', 'Girone B', 'Girone C', 'Girone D', 'Girone E', 'Girone F', 'Girone G', 'Girone H', 'Girone I'], size: 18, down: 3, upDirect: 1 },
      t5('Promozione', ['Nord', 'Sud'], 18),
    ],
  },
  FRA: {
    id: 'FRA', name: 'France', adjective: 'French', language: 'French', strength: 0, money: 0.9, defaultCurrency: '€',
    cupName: 'Coupe Nationale',
    tiers: [
      { tier: 1, name: 'Division Élite', groupNames: [''], size: 18, down: 2, upDirect: 0 },
      { tier: 2, name: 'Division 2', groupNames: [''], size: 18, down: 2, upDirect: 2, playoff: { from: 3, to: 5, winners: 1, legs: 1, finalLegs: 1 }, vsUpper: { upperPos: 16, legs: 2 } },
      { tier: 3, name: 'Championnat National', groupNames: [''], size: 18, down: 3, upDirect: 2, vsUpper: { upperPos: 16, lowerPos: 3, legs: 2 } },
      { tier: 4, name: 'National Régional', groupNames: ['Groupe A', 'Groupe B', 'Groupe C'], size: 16, down: 3, upDirect: 1 },
      t5('Ligue Régionale', ['Nord', 'Sud'], 16),
    ],
  },
  NED: {
    id: 'NED', name: 'Netherlands', adjective: 'Dutch', language: 'Dutch', strength: -2, money: 0.7, defaultCurrency: '€',
    cupName: 'Bondsbeker',
    tiers: [
      { tier: 1, name: 'Hoofdklasse', groupNames: [''], size: 18, down: 2, upDirect: 0 },
      { tier: 2, name: 'Eerste Klasse', groupNames: [''], size: 20, down: 2, upDirect: 2, playoff: { from: 3, to: 7, winners: 1, legs: 2, finalLegs: 2 }, vsUpper: { upperPos: 16, legs: 2 } },
      { tier: 3, name: 'Tweede Klasse', groupNames: [''], size: 18, down: 2, upDirect: 2 },
      { tier: 4, name: 'Derde Klasse', groupNames: ['Noord', 'Zuid'], size: 18, down: 3, upDirect: 1 },
      t5('Vierde Klasse', ['Noord', 'Zuid'], 16),
    ],
  },
  POR: {
    id: 'POR', name: 'Portugal', adjective: 'Portuguese', language: 'Portuguese', strength: -2, money: 0.65, defaultCurrency: '€',
    cupName: 'Taça Nacional',
    tiers: [
      { tier: 1, name: 'Liga Nacional', groupNames: [''], size: 18, down: 2, upDirect: 0 },
      { tier: 2, name: 'Segunda Liga', groupNames: [''], size: 18, down: 2, upDirect: 2, vsUpper: { upperPos: 16, lowerPos: 3, legs: 2 } },
      { tier: 3, name: 'Liga Três', groupNames: ['Série Norte', 'Série Sul'], size: 10, down: 4, upDirect: 1 },
      { tier: 4, name: 'Campeonato Regional', groupNames: ['Série A', 'Série B', 'Série C', 'Série D'], size: 14, down: 3, upDirect: 1 },
      t5('Distrital', ['Norte', 'Sul'], 16),
    ],
  },
  BEL: {
    id: 'BEL', name: 'Belgium', adjective: 'Belgian', language: 'Dutch', strength: -3, money: 0.6, defaultCurrency: '€',
    cupName: 'Beker van België',
    tiers: [
      { tier: 1, name: 'Ereklasse', groupNames: [''], size: 16, down: 2, upDirect: 0 },
      { tier: 2, name: 'Tweede Klasse', groupNames: [''], size: 17, down: 2, upDirect: 2 },
      { tier: 3, name: 'Derde Klasse', groupNames: ['Vlaanderen', 'Wallonie'], size: 14, down: 3, upDirect: 1 },
      { tier: 4, name: 'Vierde Klasse', groupNames: ['Reeks A', 'Reeks B', 'Reeks C'], size: 16, down: 3, upDirect: 1 },
      t5('Provinciale', ['Noord', 'Zuid'], 16),
    ],
  },
};

export const NATION_IDS = Object.keys(NATIONS) as NationId[];

/** Matchdays a group plays in a season (double round robin). */
export function matchdays(size: number): number {
  return size % 2 === 0 ? (size - 1) * 2 : size * 2;
}

export function leagueWeeks(nation: NationId): number {
  return Math.max(...NATIONS[nation].tiers.map((t) => matchdays(t.size)));
}

export function groupLabel(rule: TierRule, groupIndex: number): string {
  const g = rule.groupNames[groupIndex];
  return g ? `${rule.name} ${g}` : rule.name;
}

/** How many clubs move up out of a tier in total (excluding 1-for-1 swaps with the tier above). */
export function promotedCount(rule: TierRule): number {
  const direct = rule.upDirect * rule.groupNames.length;
  const playoff = rule.playoff && !(rule.vsUpper && rule.vsUpper.lowerPos === undefined) ? rule.playoff.winners : 0;
  return direct + playoff;
}
