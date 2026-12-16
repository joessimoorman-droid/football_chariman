import { describe, expect, it } from 'vitest';
import { academyOf, youthIntake } from '../academy';
import { migrate, beginNextSeason, playWeek, squadIndex, squadOf, startSeason } from '../engine';
import { cannotLoan, endLoan, loanedOut, loanLengths, loanOffers, loanOut } from '../loanOut';
import { Rng } from '../rng';
import { generateBids, setListed } from '../transfers';
import type { GameState } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(seed = 41): GameState {
  const s = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(s);
  return s;
}

const mine = (s: GameState) => Object.values(s.players).filter((p) => p.clubId === s.playerClubId && !p.academy && !p.loan);

function playToSeasonEnd(s: GameState) {
  while (s.phase === 'season') playWeek(s);
}

describe('loaning players out', () => {
  it('offers clubs plus a non-league side and sends the player to the host squad', () => {
    const s = newGame();
    // The weakest player some club would play (with the very weakest, it depends on the generated world).
    const p = mine(s).sort((a, b) => a.rating - b.rating).find((x) => loanOffers(s, x).length > 1)!;
    const offers = loanOffers(s, p);
    expect(offers.length).toBeGreaterThan(1);
    expect(offers[offers.length - 1].clubId).toBe(0);
    const host = offers.find((o) => o.clubId > 0)!;
    expect(loanOut(s, p.id, host, loanLengths(s)[0])).toBeNull();
    expect(p.clubId).toBe(s.playerClubId);
    expect(squadOf(s, s.playerClubId).some((x) => x.id === p.id)).toBe(false);
    expect(squadOf(s, host.clubId).some((x) => x.id === p.id)).toBe(true);
    expect(squadIndex(s).get(host.clubId)!.some((x) => x.id === p.id)).toBe(true);
    expect(loanedOut(s).map((x) => x.id)).toEqual([p.id]);
    expect(cannotLoan(s, p)).toMatch(/already/);
    expect(setListed(s, p.id, true)).toMatch(/loan/);
  });

  it('plays for the host, then comes back at the end of a half-season loan', () => {
    const s = newGame();
    // The weakest player a club would start (with the very weakest, it depends on the generated world).
    const p = mine(s).sort((a, b) => a.rating - b.rating).find((x) => loanOffers(s, x).some((o) => o.clubId > 0 && o.role === 'Starter'))!;
    const host = loanOffers(s, p).find((o) => o.clubId > 0 && o.role === 'Starter')!;
    const half = loanLengths(s).find((l) => l.id === 'half')!;
    loanOut(s, p.id, host, half);
    while (p.loan && s.phase === 'season') playWeek(s);
    expect(p.loan).toBeUndefined();
    expect(s.phase).toBe('season');
    expect(s.news.some((n) => n.title.includes('back from loan'))).toBe(true);
    expect(p.seasonApps).toBeGreaterThan(0);
  });

  it('gives academy youngsters on a non-league loan games and faster growth', () => {
    let loanedGrowth = 0;
    let stayedGrowth = 0;
    for (const seed of [3, 4, 5]) {
      const s = newGame(seed);
      const kids = youthIntake(s, new Rng(seed));
      for (const k of kids) {
        k.potential = k.rating + 25;
        k.growthCurve = 0;
      }
      // The two best of the intake: a weak one gets few games anywhere, which depends on the generated world.
      const [a, b] = [...kids].sort((x, y) => y.rating - x.rating);
      const start = { a: a.rating, b: b.rating };
      const offer = loanOffers(s, a).find((o) => o.clubId === 0)!;
      expect(loanOut(s, a.id, offer, loanLengths(s).find((l) => l.id === 'full')!)).toBeNull();
      expect(academyOf(s).some((x) => x.id === a.id)).toBe(false);
      playToSeasonEnd(s);
      expect(a.loan).toBeUndefined();
      expect(a.academy).toBe(true);
      expect(a.seasonApps).toBeGreaterThan(10);
      loanedGrowth += a.rating - start.a;
      stayedGrowth += b.rating - start.b;
    }
    expect(loanedGrowth).toBeGreaterThan(stayedGrowth);
  });

  it('keeps loanees out of bids and safe from AI squad clear-outs over the summer', () => {
    const s = newGame(9);
    playToSeasonEnd(s);
    // The weakest player that a league club wants on loan.
    const p = mine(s).sort((a, b) => a.rating - b.rating).find((x) => loanOffers(s, x).some((o) => o.clubId > 0))!;
    p.contractYears = 3;
    const host = loanOffers(s, p).find((o) => o.clubId > 0)!;
    expect(loanOut(s, p.id, host, loanLengths(s).find((l) => l.id === 'full')!)).toBeNull();
    beginNextSeason(s);
    expect(s.players[p.id]).toBeDefined();
    expect(p.clubId).toBe(s.playerClubId);
    expect(p.loan?.clubId).toBe(host.clubId);
    for (let i = 0; i < 30; i++) generateBids(s, new Rng(i));
    expect(s.incomingBids.some((b) => b.playerId === p.id)).toBe(false);
    endLoan(s, p.id, true);
    expect(p.loan).toBeUndefined();
    expect(squadOf(s, s.playerClubId).some((x) => x.id === p.id)).toBe(true);
  });

  it('stops the first team going below the minimum and loads older saves', () => {
    const s = newGame();
    const squad = mine(s);
    while (mine(s).length > 18) {
      const p = mine(s)[0];
      loanOut(s, p.id, loanOffers(s, p).at(-1)!, loanLengths(s)[0]);
    }
    expect(cannotLoan(s, mine(s)[0])).toMatch(/at least/);
    expect(squad.length).toBeGreaterThan(18);
    const old = JSON.parse(JSON.stringify(newGame()));
    for (const p of Object.values(old.players) as { loan?: unknown }[]) delete p.loan;
    const loaded = migrate(old);
    expect(loanedOut(loaded)).toHaveLength(0);
    playWeek(loaded);
  });
});
