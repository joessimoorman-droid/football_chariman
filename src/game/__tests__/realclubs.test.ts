import { describe, expect, it } from 'vitest';
import { NATIONS, NATION_IDS } from '../nations';
import { CREST_SHAPE_BY_ID, EMBLEM_BY_ID } from '../emblems';
import { realClubs } from '../realClubs';
import type { NationId } from '../types';
import { awayKitOf, createWorld, matchKits, PRESETS } from '../worldgen';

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
    expect(red.badge.shape).toBe('shield');
    expect(red.badge.layers?.map((l) => l.emblem)).toEqual(['trident', 'ship']);
    expect(red.awayKit).toEqual({ primary: '#ffffff', secondary: '#da291c', pattern: 'plain' });
    const all = Object.values(s.clubs).map((c) => c.name);
    expect(new Set(all).size).toBe(all.length);
  });

  it('never gives an AI club the name the player chose', () => {
    const s = newGame('ENG', 'Manchester Unity');
    expect(Object.values(s.clubs).filter((c) => c.name === 'Manchester Unity')).toHaveLength(1);
    expect(s.clubs[s.playerClubId].name).toBe('Manchester Unity');
  });

  it('every look-alike has a crest with known shapes and designs, and an away kit', () => {
    for (const nation of NATION_IDS) {
      for (const c of realClubs(nation)) {
        expect(CREST_SHAPE_BY_ID[c.badge.shape], c.name).toBeDefined();
        for (const l of c.badge.layers ?? []) expect(EMBLEM_BY_ID[l.emblem], `${c.name} ${l.emblem}`).toBeDefined();
        expect(c.away.primary).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it('visitors change to their away kit when the shirts clash, and old saves get one made up', () => {
    const red = { kit: { primary: '#d71920', secondary: '#ffffff' } };
    const alsoRed = { kit: { primary: '#e30613', secondary: '#000000' }, awayKit: { primary: '#ffffff', secondary: '#e30613' } };
    expect(matchKits(red, alsoRed)[1]).toEqual(alsoRed.awayKit);
    const blue = { kit: { primary: '#0055a4', secondary: '#ffffff' } };
    expect(matchKits(red, blue)[1]).toBe(blue.kit);
    expect(awayKitOf(red)).toEqual({ primary: '#ffffff', secondary: '#d71920', pattern: 'plain' });
  });
});
