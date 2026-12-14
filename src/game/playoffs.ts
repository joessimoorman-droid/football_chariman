import { addNews } from './engine';
import { anyClub, playRound, tieLine, tieMatches, type CupMatch, type CupWeek } from './cups';
import { tierRule } from './league';
import type { Rng } from './rng';
import type { CupRound, GameState, MatchResult, Player, PlayoffBracket, PlayoffSwap, Playoffs } from './types';

// The promotion playoffs and the promotion/relegation playoffs against the
// tier above. They are drawn when the league season ends and played round by
// round in the off-season weeks (week numbers here are off-season weeks).
// Next season's leagues are worked out once the last one is decided.

export const SWAP_ROUND = 'Promotion/relegation playoff';

export function playoffName(state: GameState, tier: number): string {
  return `${tierRule(state.nation, tier).name} playoff`;
}

/** Clubs still in a bracket: the top seeds before the first round, then the byes and winners of the last round. */
function aliveIn(b: PlayoffBracket): number[] {
  const r = b.rounds[b.rounds.length - 1];
  if (!r) return b.seeds;
  const through = new Set([...r.byes, ...r.ties.map((t) => t.winner)]);
  return b.seeds.filter((s) => through.has(s));
}

/** Draw the bracket's next round from the given week, or name its winner. Top seeds get byes when numbers need them. */
function drawRound(state: GameState, b: PlayoffBracket, week: number): void {
  const alive = aliveIn(b);
  if (alive.length <= 1) {
    b.winner = alive[0];
    return;
  }
  let size = 1;
  while (size < alive.length) size *= 2;
  const byes = alive.slice(0, size - alive.length);
  const playing = alive.slice(size - alive.length);
  const final = alive.length === 2;
  const legs = final ? b.finalLegs : b.legs;
  const ties = [];
  for (let i = 0; i < playing.length / 2; i++) {
    const hi = playing[i];
    const lo = playing[playing.length - 1 - i];
    // Over two legs the higher seed hosts the second leg; a one-off is at the higher seed's ground, or neutral for a final.
    ties.push(legs === 2 ? { id: state.nextId++, home: lo, away: hi, legs: [], twoLegs: true } : { id: state.nextId++, home: hi, away: lo, legs: [], twoLegs: false, neutral: final || undefined });
  }
  const name = final ? 'Final' : alive.length <= 4 ? 'Semi-finals' : 'Quarter-finals';
  b.rounds.push({ name, weeks: legs === 2 ? [week, week + 1] : [week], ties, byes });
}

function drawSwap(state: GameState, s: PlayoffSwap, week: number): void {
  if (s.challenger === undefined) return;
  const tie = s.legs === 2
    ? { id: state.nextId++, home: s.challenger, away: s.defender, legs: [], twoLegs: true }
    : { id: state.nextId++, home: s.defender, away: s.challenger, legs: [], twoLegs: false };
  s.round = { name: SWAP_ROUND, weeks: s.legs === 2 ? [week, week + 1] : [week], ties: [tie], byes: [] };
}

/** Draw the first rounds. Called when the league season ends. */
export function startPlayoffs(state: GameState, po: Playoffs): void {
  state.playoffs = po;
  for (const b of po.brackets) drawRound(state, b, 0);
  for (const s of po.swaps) drawSwap(state, s, 0);
}

function swapDone(s: PlayoffSwap): boolean {
  return s.challenger === undefined ? false : s.round?.ties[0].winner !== undefined;
}

/** Every playoff has been decided. */
export function playoffsDone(po: Playoffs): boolean {
  return po.brackets.every((b) => b.winner !== undefined) && po.swaps.every(swapDone);
}

function note(po: Playoffs, tier: number, line: string): void {
  (po.notes[tier] ??= []).push(line);
}

/** Play the playoff legs that fall in this off-season week, drawing the next rounds as rounds finish. */
export function playPlayoffWeek(state: GameState, rng: Rng, idx: Map<number, Player[]>, week: number, played: Set<number>): CupWeek {
  const out: CupWeek = { playerMatch: null, results: [] };
  const po = state.playoffs;
  if (!po || po.settled) return out;
  const me = state.playerClubId;
  const names = (id: number) => anyClub(state, id).name;
  const collect = (res: { results: MatchResult[]; playerMatch: MatchResult | null }) => {
    if (res.playerMatch) out.playerMatch = res.playerMatch;
    out.results.push(...res.results);
  };

  po.brackets.forEach((b, i) => {
    if (b.winner !== undefined) return;
    const round = b.rounds[b.rounds.length - 1];
    const res = playRound(state, rng, idx, round, playoffName(state, b.tier), 'PO', week, played);
    collect(res);
    if (!res.finished || !res.results.length) return;
    for (const t of round.ties) note(po, b.tier, `${round.name}: ${tieLine(state, t)}`);
    drawRound(state, b, week + 1);
    if (b.winner === undefined) return;
    note(po, b.tier, `${names(b.winner)} win the playoff`);
    const rule = tierRule(state.nation, b.tier);
    if (!rule.vsUpper || rule.vsUpper.lowerPos !== undefined) po.promoted[b.tier - 1].push(b.winner);
    if (b.winner === me) addNews(state, `${anyClub(state, me).shortName} win the playoff!`, rule.vsUpper && rule.vsUpper.lowerPos === undefined ? 'One more tie to go: the promotion/relegation playoff against a club from the league above.' : 'Promotion is sealed.', 'good');
    for (const s of po.swaps) {
      if (s.fromBracket !== i) continue;
      s.challenger = b.winner;
      drawSwap(state, s, week + 1);
    }
  });

  for (const s of po.swaps) {
    if (!s.round || swapDone(s)) continue;
    const res = playRound(state, rng, idx, s.round, playoffName(state, s.tier), 'PO', week, played);
    collect(res);
    if (!res.finished || !res.results.length) continue;
    const tie = s.round.ties[0];
    const line = `${SWAP_ROUND}: ${tieLine(state, tie)}`;
    note(po, s.tier, line);
    note(po, s.tier - 1, line);
    const challenger = s.challenger!;
    if (tie.winner === challenger) {
      po.promoted[s.tier - 1].push(challenger);
      po.relegated[s.tier - 2].push(s.defender);
      note(po, s.tier, `${names(challenger)} go up, ${names(s.defender)} go down`);
    } else note(po, s.tier, `${names(s.defender)} stay up`);
  }
  return out;
}

function rounds(po: Playoffs): { tier: number; round: CupRound }[] {
  return [
    ...po.brackets.flatMap((b) => b.rounds.map((round) => ({ tier: b.tier, round }))),
    ...po.swaps.filter((s) => s.round).map((s) => ({ tier: s.tier, round: s.round! })),
  ];
}

/** A club's playoff matches drawn so far, in week order. Weeks are off-season weeks. */
export function playoffMatchesFor(state: GameState, clubId = state.playerClubId): CupMatch[] {
  const po = state.playoffs;
  if (!po || po.season !== state.season) return [];
  const out: CupMatch[] = [];
  for (const { tier, round } of rounds(po)) {
    const t = round.ties.find((x) => x.home === clubId || x.away === clubId);
    if (t) out.push(...tieMatches(state, t, round, 'playoff', playoffName(state, tier), 'PO').map((m) => ({ ...m, when: `Off-season week ${m.week + 1}` })));
  }
  return out.sort((a, b) => a.week - b.week);
}

/** The club has a place in this off-season's playoffs (drawn now, or waiting for a bracket winner). */
export function inPlayoffs(state: GameState, clubId = state.playerClubId): boolean {
  const po = state.playoffs;
  if (!po || po.settled) return false;
  return po.brackets.some((b) => b.seeds.includes(clubId)) || po.swaps.some((s) => s.defender === clubId || s.challenger === clubId);
}

/** The club is in the playoffs and its fate is not decided yet (it has a tie to play, a bye, or a final tie waiting). */
export function stillInPlayoffs(state: GameState, clubId = state.playerClubId): boolean {
  const po = state.playoffs;
  if (!po || po.settled || po.season !== state.season) return false;
  if (po.brackets.some((b) => b.winner === undefined && (aliveIn(b).includes(clubId) || b.rounds.at(-1)?.ties.some((t) => t.winner === undefined && (t.home === clubId || t.away === clubId))))) return true;
  return po.swaps.some((s) => !swapDone(s) && (s.defender === clubId || s.challenger === clubId));
}

/** Playoff result lines for a tier so far, and for the tier below (its playoff can relegate a club from this one). */
export function playoffNotesFor(state: GameState, tier: number): string[] {
  const po = state.playoffs;
  if (!po) return [];
  return [...(po.notes[tier] ?? []), ...(po.notes[tier + 1] ?? [])].filter((v, i, a) => a.indexOf(v) === i);
}
