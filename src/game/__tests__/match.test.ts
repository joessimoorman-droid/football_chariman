import { describe, expect, it } from 'vitest';
import { sideFor, startSeason } from '../engine';
import { isAvailable } from '../lineup';
import { applyMatchToPlayers, simulateMatch } from '../match';
import { Rng } from '../rng';
import { createWorld, PRESETS } from '../worldgen';
import type { GameState, MatchResult } from '../types';

function newGame(seed = 42): GameState {
  const state = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(state);
  return state;
}

function playMany(state: GameState, count: number): MatchResult[] {
  const ids = Object.keys(state.clubs).map(Number).slice(0, 20);
  const rng = new Rng(7);
  const results: MatchResult[] = [];
  for (let i = 0; i < count; i++) {
    const h = ids[i % 20];
    const a = ids[(i * 7 + 3) % 20];
    if (h === a) continue;
    results.push(simulateMatch(rng, state.players, sideFor(state, h), sideFor(state, a), { fixtureId: 0, groupId: 'x', week: 1, attendance: 0 }));
  }
  return results;
}

describe('cards', () => {
  const state = newGame();
  const results = playMany(state, 9000);

  it('shows red cards at a realistic rate', () => {
    const reds = results.flatMap((r) => r.events).filter((e) => e.type === 'red').length;
    const perTeam = reds / (results.length * 2);
    expect(perTeam).toBeGreaterThan(0.03);
    expect(perTeam).toBeLessThan(0.1);
  });

  it('weakens the side that goes down to ten men', () => {
    // An early red card is rare (about 150 in 9,000 matches), so pool four generated worlds to keep the seed's luck out of it.
    let gd = 0;
    let n = 0;
    let baseGd = 0;
    let base = 0;
    for (const r of [results, ...[1, 2, 3].map((seed) => playMany(newGame(seed), 9000))].flat()) {
      const reds = r.events.filter((e) => e.type === 'red');
      if (reds.length === 0) {
        baseGd += r.homeGoals - r.awayGoals;
        base++;
      } else if (reds.length === 1 && reds[0].side === 'home' && reds[0].minute < 46) {
        gd += r.homeGoals - r.awayGoals;
        n++;
      }
    }
    expect(gd / n).toBeLessThan(baseGd / base - 0.5);
  });

  it('always puts someone in goal after the keeper is sent off', () => {
    let seen = 0;
    for (const r of results) {
      for (const red of r.events.filter((e) => e.type === 'red')) {
        const lineup = red.side === 'home' ? r.homeLineup : r.awayLineup;
        if (lineup.find((e) => e.playerId === red.playerId)?.slot !== 'GK') continue;
        seen++;
        const cover = r.events.find(
          (e) => e.side === red.side && e.minute === red.minute && ((e.type === 'sub' && e.text.includes('in goal')) || e.type === 'keeper'),
        );
        expect(cover, red.text).toBeDefined();
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('bans for one match after two yellows, also for events from older saves', () => {
    const p = Object.values(state.players)[0];
    p.banMatches = 0;
    const base = { fixtureId: 0, groupId: 'x', week: 1, home: 0, away: 0, homeGoals: 0, awayGoals: 0, homeLineup: [], awayLineup: [], homeSubs: [], awaySubs: [], attendance: 0 } as unknown as MatchResult;
    applyMatchToPlayers(new Rng(1), { ...base, events: [{ minute: 50, type: 'red', side: 'home', playerId: p.id, secondYellow: true, text: '' }] }, state.players, [], []);
    expect(p.banMatches).toBe(1);
    p.banMatches = 0;
    applyMatchToPlayers(new Rng(1), { ...base, events: [{ minute: 50, type: 'red', side: 'home', playerId: p.id, text: 'Second yellow: X is sent off' }] }, state.players, [], []);
    expect(p.banMatches).toBe(1);
    p.banMatches = 0;
  });

  it('names a reserve keeper on the bench', () => {
    const club = Object.values(state.clubs)[0];
    const side = sideFor(state, club.id);
    const spare = side.squad.filter((p) => isAvailable(p) && p.positions.includes('GK') && !side.lineup.starters.some((e) => e.playerId === p.id));
    if (spare.length) expect(side.lineup.bench.some((id) => state.players[id].positions.includes('GK'))).toBe(true);
  });
});
