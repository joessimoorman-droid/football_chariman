// The dressing room: who lifts the group, who drags it down, and the named
// friendships and feuds between players at the chairman's club.
//
// Influences are worked out from the players each time (personality, traits,
// age and how happy they are), so they need nothing in the save and work for
// every club. Friendships and feuds are only kept for the player club, in
// state.dressingRoom. Both feed the chemistry factors in chemistry.ts.

import { NATIONS } from './nations';
import { fullName } from './players';
import { lineOf } from './positions';
import { Rng } from './rng';
import type { Bond, DressingRoom, GameState, Player } from './types';

export const DRESSING_ROOM = {
  /** Most friendships and feuds kept at once. */
  maxFriendships: 4,
  maxFeuds: 2,
  /** A player is in at most this many friendships and feuds. */
  maxBondsPerPlayer: 2,
  /** Weekly chances. */
  friendshipChance: 0.06,
  feudFadeChance: 0.03,
  /** Chemistry points for each friend or feud a player has at the club. */
  friendBonus: 3,
  friendCap: 5,
  feudPenalty: -5,
  feudCap: -8,
  /** How much the sum of everyone else's influence moves a player's chemistry. */
  atmosphereScale: 0.5,
  atmosphereMin: -6,
  atmosphereMax: 4,
  /** Morale a player loses when his friend leaves the club. */
  friendLeavesMorale: -6,
  /** Morale at which a refused or listed transfer request is withdrawn. */
  withdrawRequestAt: 65,
  /** Transfer requests come from players below this morale. */
  requestBelow: 32,
  /** A player who has asked to leave is worth less. */
  requestValueFactor: 0.8,
};

export type InfluenceTone = 'positive' | 'neutral' | 'negative';

export interface Influence {
  tone: InfluenceTone;
  /** Short reason shown in the dressing room list. */
  label: string;
  /** How much they move the atmosphere: about −2 to +1.5. */
  weight: number;
}

// ---------- influences ----------

/** How one player affects the rest of the dressing room. */
export function influenceOf(p: Player, bonds: Bond[] = []): Influence {
  const leader = p.personality === 'Leader' || p.traits.includes('Leader');
  const feuds = bonds.filter((b) => b.kind === 'feud' && (b.a === p.id || b.b === p.id)).length;

  // The negatives first: one bad thing outweighs a good one.
  if (p.transferRequest === 'refused') return { tone: 'negative', label: 'Wants out and lets everyone know it', weight: -2 };
  if (p.personality === 'Ego' && p.morale < 50) return { tone: 'negative', label: 'Sulking star, sours the mood', weight: -1.5 };
  if (p.personality === 'Hothead' && p.morale < 50) return { tone: 'negative', label: 'Short fuse, flare-ups in training', weight: -1.5 };
  if (feuds > 0) return { tone: 'negative', label: 'Feud splits the dressing room', weight: -1 };
  if (p.personality === 'Mercenary' && p.morale < 50) return { tone: 'negative', label: 'Only here for the money', weight: -1 };
  if (p.morale < 35) return { tone: 'negative', label: 'Very unhappy, moans to teammates', weight: -1 };

  if (leader && p.morale >= 40) return { tone: 'positive', label: p.age >= 28 ? 'Leader, keeps standards high' : 'Born leader, others follow him', weight: 1.5 };
  if (p.personality === 'Team player' && p.morale >= 50) return { tone: 'positive', label: 'Team player, lifts the group', weight: 1 };
  if (p.personality === 'Loyal' && p.age >= 29) return { tone: 'positive', label: 'Club servant, sets the tone', weight: 1 };
  if (p.age >= 31 && p.morale >= 60) return { tone: 'positive', label: 'Experienced head, calms the young ones', weight: 0.5 };

  if (p.personality === 'Ego') return { tone: 'neutral', label: 'Big ego, happy for now', weight: 0 };
  if (p.personality === 'Hothead') return { tone: 'neutral', label: 'Hothead, calm while things go well', weight: 0 };
  if (p.personality === 'Mercenary') return { tone: 'neutral', label: 'Keeps an eye on his pay', weight: 0 };
  if (p.age <= 20) return { tone: 'neutral', label: 'Still finding his feet', weight: 0 };
  return { tone: 'neutral', label: 'Gets on with his job', weight: 0 };
}

export function squadInfluences(squad: Player[], bonds: Bond[] = []): Map<number, Influence> {
  return new Map(squad.map((p) => [p.id, influenceOf(p, bonds)]));
}

/** The dressing room atmosphere a player feels: everyone else's influence added up. */
export function atmosphereFor(p: Player, squad: Player[], influences: Map<number, Influence>): number {
  let sum = 0;
  for (const o of squad) if (o.id !== p.id) sum += influences.get(o.id)?.weight ?? 0;
  const v = sum * DRESSING_ROOM.atmosphereScale;
  return Math.max(DRESSING_ROOM.atmosphereMin, Math.min(DRESSING_ROOM.atmosphereMax, v));
}

/** Chemistry from a player's friends and feuds at the club (0 when he has none). */
export function bondsEffect(p: Player, squad: Player[], bonds: Bond[]): number {
  if (!bonds.length) return 0;
  const here = new Set(squad.map((o) => o.id));
  let friends = 0;
  let feuds = 0;
  for (const b of bonds) {
    const other = b.a === p.id ? b.b : b.b === p.id ? b.a : -1;
    if (other < 0 || !here.has(other)) continue;
    if (b.kind === 'friendship') friends++;
    else feuds++;
  }
  const plus = Math.min(DRESSING_ROOM.friendCap, friends * DRESSING_ROOM.friendBonus);
  const minus = Math.max(DRESSING_ROOM.feudCap, feuds * DRESSING_ROOM.feudPenalty);
  return plus + minus;
}

/** A label for the whole room, from the summed influences of the squad. */
export function roomMood(squad: Player[], influences: Map<number, Influence>): { label: string; tone: InfluenceTone; score: number } {
  const score = squad.reduce((s, p) => s + (influences.get(p.id)?.weight ?? 0), 0);
  if (score >= 6) return { label: 'Buzzing', tone: 'positive', score };
  if (score >= 2) return { label: 'Good', tone: 'positive', score };
  if (score > -2) return { label: 'Mixed', tone: 'neutral', score };
  if (score > -6) return { label: 'Tense', tone: 'negative', score };
  return { label: 'Toxic', tone: 'negative', score };
}

// ---------- friendships and feuds ----------

export function dressingRoomOf(state: GameState): DressingRoom {
  if (!state.dressingRoom) {
    state.dressingRoom = { bonds: [] };
    // A side rng, so seeding a room never shifts the main game's dice.
    seedBonds(state, new Rng((state.rngState ^ 0x5eed) >>> 0));
  }
  return state.dressingRoom;
}

export function bondsOf(state: GameState): Bond[] {
  return state.dressingRoom?.bonds ?? [];
}

/** First-team players at the club, including those out on loan. */
function clubPlayers(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === state.playerClubId && !p.academy);
}

function bondCount(bonds: Bond[], id: number): number {
  return bonds.filter((b) => b.a === id || b.b === id).length;
}

function bonded(bonds: Bond[], a: number, b: number): boolean {
  return bonds.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
}

function nationName(code: string): string {
  return NATIONS[code as keyof typeof NATIONS]?.name ?? '';
}

function friendshipScore(a: Player, b: Player): number {
  let s = 0.5;
  if (a.language === b.language) s += 2;
  if (a.nationality === b.nationality && a.nationality !== 'RoW') s += 1;
  if (Math.abs(a.age - b.age) <= 3) s += 1;
  if (a.age <= 21 && b.age <= 21) s += 1;
  for (const p of [a, b]) {
    if (p.personality === 'Team player' || p.personality === 'Loyal') s += 1;
    if (p.personality === 'Ego' || p.personality === 'Hothead') s -= 0.5;
  }
  return Math.max(0.1, s);
}

function friendshipReason(a: Player, b: Player): string {
  if (a.nationality === b.nationality && a.nationality !== 'RoW' && nationName(a.nationality)) return `Both from ${nationName(a.nationality)}`;
  if (a.language === b.language && a.nationality !== b.nationality) return `Share a language`;
  if (a.age <= 21 && b.age <= 21) return 'Came up together';
  if (a.age >= 30 && b.age >= 30) return 'The old guard';
  if (lineOf(a.positions[0]) === lineOf(b.positions[0])) return 'Great understanding on the pitch';
  return 'Hit it off in training';
}

function feudScore(a: Player, b: Player): number {
  let s = 0.3;
  for (const p of [a, b]) {
    if (p.personality === 'Ego' || p.personality === 'Hothead') s += 2;
    if (p.personality === 'Mercenary') s += 0.5;
    if (p.personality === 'Team player') s -= 1;
    if (p.morale < 50) s += 0.5;
  }
  if (a.positions[0] === b.positions[0]) s += 2;
  if (a.language !== b.language) s += 0.5;
  if (Math.abs(a.rating - b.rating) <= 5 && Math.max(a.wage, b.wage) > 1.5 * Math.min(a.wage, b.wage)) s += 1;
  return Math.max(0.05, s);
}

export function feudReason(a: Player, b: Player): string {
  if (a.positions[0] === b.positions[0]) return a.positions[0] === 'ST' ? 'Refuse to pass to each other' : `Fighting for the same ${a.positions[0]} spot`;
  if (Math.abs(a.rating - b.rating) <= 5 && Math.max(a.wage, b.wage) > 1.5 * Math.min(a.wage, b.wage)) return 'Row over wages';
  if ((a.personality === 'Ego' || a.personality === 'Hothead') && (b.personality === 'Ego' || b.personality === 'Hothead')) return 'Clash of egos';
  return 'Bust-up in training';
}

/** Picks a likely pair for a new bond, or null when the room has no room for one. */
export function pickPair(state: GameState, rng: Rng, kind: Bond['kind']): [Player, Player] | null {
  const bonds = bondsOf(state);
  const pool = clubPlayers(state).filter((p) => !p.loan && bondCount(bonds, p.id) < DRESSING_ROOM.maxBondsPerPlayer);
  const pairs: [Player, Player][] = [];
  const weights: number[] = [];
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i];
      const b = pool[j];
      if (bonded(bonds, a.id, b.id)) continue;
      pairs.push([a, b]);
      const w = kind === 'friendship' ? friendshipScore(a, b) : feudScore(a, b);
      weights.push(w * w);
    }
  }
  if (!pairs.length) return null;
  return rng.weighted(pairs, weights);
}

export function addBond(state: GameState, kind: Bond['kind'], a: Player, b: Player, reason?: string): Bond {
  const room = dressingRoomOf(state);
  const bond: Bond = {
    id: state.nextId++,
    kind,
    a: a.id,
    b: b.id,
    reason: reason ?? (kind === 'friendship' ? friendshipReason(a, b) : feudReason(a, b)),
    season: state.season,
    week: state.week,
  };
  room.bonds.push(bond);
  return bond;
}

export function canAddFeud(state: GameState): boolean {
  return bondsOf(state).filter((b) => b.kind === 'feud').length < DRESSING_ROOM.maxFeuds;
}

/** A new or migrated career starts with a friendship or two. */
function seedBonds(state: GameState, rng: Rng): void {
  if (!state.clubs[state.playerClubId]) return;
  const n = rng.int(1, 2);
  for (let i = 0; i < n; i++) {
    const pair = pickPair(state, rng, 'friendship');
    if (pair) addBond(state, 'friendship', pair[0], pair[1]);
  }
}

function news(state: GameState, title: string, body: string, tone: 'good' | 'bad' | 'neutral'): void {
  state.news.unshift({ id: state.nextId++, week: state.week, season: state.season, title, body, tone });
  state.news = state.news.slice(0, 60);
}

/** Weekly: players who left break their bonds, feuds fade, friendships form, transfer requests settle. */
export function dressingRoomWeek(state: GameState, rng: Rng): void {
  const room = dressingRoomOf(state);
  const clubId = state.playerClubId;
  const atClub = (id: number) => {
    const p = state.players[id];
    return !!p && p.clubId === clubId && !p.academy;
  };

  const kept: Bond[] = [];
  for (const b of room.bonds) {
    const aHere = atClub(b.a);
    const bHere = atClub(b.b);
    if (aHere && bHere) {
      if (b.kind === 'feud' && rng.chance(DRESSING_ROOM.feudFadeChance)) {
        news(state, 'Feud over', `${fullName(state.players[b.a])} and ${fullName(state.players[b.b])} have patched things up.`, 'good');
        continue;
      }
      kept.push(b);
      continue;
    }
    if (b.kind === 'friendship' && (aHere || bHere)) {
      const stays = state.players[aHere ? b.a : b.b];
      const gone = state.players[aHere ? b.b : b.a];
      stays.morale = Math.max(5, stays.morale + DRESSING_ROOM.friendLeavesMorale);
      if (gone) news(state, `${stays.lastName} misses his friend`, `${fullName(stays)} is down since ${fullName(gone)} left the club.`, 'bad');
    }
  }
  room.bonds = kept;

  const friendships = kept.filter((b) => b.kind === 'friendship').length;
  if (friendships < DRESSING_ROOM.maxFriendships && rng.chance(DRESSING_ROOM.friendshipChance)) {
    const pair = pickPair(state, rng, 'friendship');
    if (pair) {
      const bond = addBond(state, 'friendship', pair[0], pair[1]);
      news(state, 'New friendship', `${fullName(pair[0])} and ${fullName(pair[1])} have become close friends (${bond.reason.toLowerCase()}). Both feel more at home. See Squad → Dressing room.`, 'good');
    }
  }

  for (const p of Object.values(state.players)) {
    if (!p.transferRequest) continue;
    if (p.clubId !== clubId) {
      p.transferRequest = undefined;
      continue;
    }
    if (p.transferRequest === 'listed' && !p.listed) p.transferRequest = 'refused';
    if (p.morale >= DRESSING_ROOM.withdrawRequestAt) {
      p.transferRequest = undefined;
      news(state, `${p.lastName} withdraws transfer request`, `${fullName(p)} is happy again and wants to stay.`, 'good');
    }
  }
}

/** The unhappiest player who might hand in a transfer request, if any. */
export function requestCandidate(state: GameState): Player | undefined {
  return clubPlayers(state)
    .filter((p) => !p.loan && !p.listed && !p.transferRequest && p.morale < DRESSING_ROOM.requestBelow)
    .sort((a, b) => a.morale - b.morale)[0];
}

/** Bonds that involve a player, with the other player. */
export function bondsFor(state: GameState, p: Player): { bond: Bond; other: Player }[] {
  return bondsOf(state)
    .map((bond) => ({ bond, other: state.players[bond.a === p.id ? bond.b : bond.b === p.id ? bond.a : -1] }))
    .filter((x): x is { bond: Bond; other: Player } => !!x.other);
}
