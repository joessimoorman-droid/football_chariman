import { describe, expect, it } from 'vitest';
import { beginNextSeason, migrate, playerClub, playerGroup, playWeek, startSeason } from '../engine';
import { acceptSponsor, maxPayout, refreshSponsorOffers, SLOTS, sponsorWeeksLeft, targetStatus } from '../money';
import { Rng } from '../rng';
import type { GameState } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function world(seed = 5, nation: GameState['nation'] = 'ENG') {
  return createWorld({
    seed, slot: 1, nation, clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
}

/** Move the player's club into the top tier, swapping with a top-tier club, before the season starts. */
function topTierGame(seed: number) {
  const s = world(seed);
  const mine = playerGroup(s);
  const top = s.groups.find((g) => g.tier === 1)!;
  const other = top.clubIds[0];
  top.clubIds[0] = s.playerClubId;
  mine.clubIds[mine.clubIds.indexOf(s.playerClubId)] = other;
  startSeason(s);
  return s;
}

describe('sponsor targets', () => {
  it('offers three one-season deals per slot, trading weekly money for a bigger bonus', () => {
    const s = world();
    startSeason(s);
    for (const slot of SLOTS) {
      const offers = s.sponsorOffers.filter((o) => o.slot === slot);
      expect(offers).toHaveLength(3);
      for (const o of offers) {
        expect(o.seasons).toBe(1);
        expect(o.target).toBeTruthy();
        expect(o.bonus).toBeGreaterThan(0);
        expect(targetStatus(s, o.target!)).toBe('open');
        expect(maxPayout(s, o)).toBe(o.perWeek * sponsorWeeksLeft(s) + o.bonus!);
      }
      const [steady, , gamble] = offers;
      expect(steady.perWeek).toBeGreaterThan(gamble.perWeek);
      expect(gamble.bonus!).toBeGreaterThan(steady.bonus!);
    }
  });

  it('never offers a promotion target in the top tier', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = topTierGame(seed);
      expect(playerGroup(s).tier).toBe(1);
      for (const o of s.sponsorOffers) expect(o.target!.kind).not.toBe('promotion');
    }
  });

  it('pays the bonus when the target is met and nothing when it is missed', () => {
    const s = world(7);
    startSeason(s);
    const slots = SLOTS.slice(0, 2);
    const [a, b] = slots.map((slot) => s.sponsorOffers.find((o) => o.slot === slot)!);
    acceptSponsor(s, a.id);
    acceptSponsor(s, b.id);
    // One easy target and one impossible one.
    a.target = { kind: 'goalsFor', value: 1, label: 'Score 1 league goal', season: s.season };
    b.target = { kind: 'goalsAgainst', value: -1, label: 'Concede no goals', season: s.season };
    while (s.phase === 'season') playWeek(s);
    while (s.lastSeasonSummary?.playoffPending) playWeek(s);
    expect(a.outcome).toBe('met');
    expect(b.outcome).toBe('missed');
    expect(s.news.some((n) => n.title === 'Sponsor bonus' && n.body.includes(a.company))).toBe(true);
    expect(s.news.some((n) => n.title === 'Sponsor target missed' && n.body.includes(b.company))).toBe(true);
    expect(playerClub(s).finances.season.Sponsors).toBeGreaterThanOrEqual(a.bonus!);
    // Deals last one season; next season brings fresh offers for every slot.
    beginNextSeason(s);
    expect(s.sponsors).toHaveLength(0);
    expect(new Set(s.sponsorOffers.map((o) => o.slot)).size).toBe(5);
    expect(s.sponsorOffers.every((o) => o.target!.season === s.season)).toBe(true);
  });

  it('replaces offers whose target was settled while they waited', () => {
    const s = world(3);
    startSeason(s);
    const o = s.sponsorOffers[0];
    o.target = { kind: 'goalsAgainst', value: -1, label: 'x', season: s.season };
    refreshSponsorOffers(s, new Rng(1));
    expect(s.sponsorOffers.some((x) => x.id === o.id)).toBe(false);
    expect(s.sponsorOffers.filter((x) => x.slot === o.slot)).toHaveLength(3);
  });

  it('keeps old saves working: old deals run on, old offers are replaced', () => {
    const s = world(9);
    startSeason(s);
    // An old-style save: a three-season deal with a promotion bonus and offers without targets.
    s.sponsors = [{ id: 9001, slot: 'Main shirt', company: 'Old Co', perWeek: 1000, seasons: 3, promotionBonusPct: 50 }];
    s.sponsorOffers = [{ id: 9002, slot: 'Sleeve', company: 'Older Co', perWeek: 500, seasons: 2 }];
    migrate(s);
    expect(s.sponsors[0].company).toBe('Old Co');
    expect(s.sponsorOffers.every((o) => o.target)).toBe(true);
    expect(new Set(s.sponsorOffers.map((o) => o.slot)).size).toBe(4);
    while (s.phase === 'season') playWeek(s);
    beginNextSeason(s);
    expect(s.sponsors.find((d) => d.company === 'Old Co')?.seasons).toBe(2);
  });
});
