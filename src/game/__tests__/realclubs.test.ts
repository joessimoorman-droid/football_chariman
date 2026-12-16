import { describe, expect, it } from 'vitest';
import { NATIONS, NATION_IDS } from '../nations';
import { realClubs } from '../realClubs';
import type { NationId } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(nation: NationId, clubName = 'Testers FC') {
  return createWorld({
    seed: 11,
    slot: 1,
    nation,
    clubName,
    town: 'Testville',
    kit: { primary: '#d62828', secondary: '#ffffff' },
    badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Test Chair',
    difficulty: 'Normal',
    sliders: PRESETS.Balanced,
  });
}

describe('look-alike real clubs', () => {
  it.each(NATION_IDS)('%s has a valid list covering its top two divisions', (nation) => {
    const list = realClubs(nation);
    const topTwo = NATIONS[nation].tiers.slice(0, 2).reduce((n, t) => n + t.size * t.groupNames.length, 0);
    expect(list.length).toBeGreaterThanOrEqual(topTwo);
    expect(new Set(list.map((c) => c.name)).size).toBe(list.length);
    expect(new Set(list.map((c) => c.short)).size).toBe(list.length);
    for (const c of list) {
      expect(c.short.length, c.name).toBeLessThanOrEqual(14);
      expect(c.kit.primary).toMatch(/^#[0-9a-f]{6}$/);
      expect(c.kit.secondary).toMatch(/^#[0-9a-f]{6}$/);
      expect(c.kit.primary, c.name).not.toBe(c.kit.secondary);
    }
  });

  it('fills the top divisions with them in order of size, with their colours and crests', () => {
    const s = newGame('ENG');
    const list = realClubs('ENG');
    const top = s.groups.find((g) => g.tier === 1)!;
    const names = top.clubIds.map((id) => s.clubs[id].name).sort();
    expect(names).toEqual(list.slice(0, top.clubIds.length).map((c) => c.name).sort());
    const red = Object.values(s.clubs).find((c) => c.name === 'Manchester Unity')!;
    expect(red.kit.primary).toBe('#da291c');
    expect(red.shortName).toBe('Man Unity');
    expect(red.badge.icon).toBe('♆');
    const all = Object.values(s.clubs).map((c) => c.name);
    expect(new Set(all).size).toBe(all.length);
  });

  it('never gives an AI club the name the player chose', () => {
    const s = newGame('ENG', 'Manchester Unity');
    expect(Object.values(s.clubs).filter((c) => c.name === 'Manchester Unity')).toHaveLength(1);
    expect(s.clubs[s.playerClubId].name).toBe('Manchester Unity');
  });
});
