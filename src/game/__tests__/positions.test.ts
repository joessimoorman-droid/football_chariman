import { describe, expect, it } from 'vitest';
import { migratePositions } from '../positions';

describe('migratePositions', () => {
  it('renames stored CD positions to CB and leaves everything else alone', () => {
    const state = {
      players: { 1: { positions: ['CD', 'CDM'], nationality: 'CD', lastName: 'CD' } },
      lastResults: [{ homeLineup: [{ playerId: 1, slot: 'CD' }], awayLineup: [{ playerId: 2, slot: 'ST' }] }],
      scouting: { assignments: [{ filters: { position: 'CD' } }] },
      windowWishes: ['CD', 'GK'],
      clubs: { 1: { name: 'CD Town', history: [{ position: 3 }] } },
    };
    migratePositions(state);
    expect(state.players[1].positions).toEqual(['CB', 'CDM']);
    expect(state.players[1].nationality).toBe('CD');
    expect(state.players[1].lastName).toBe('CD');
    expect(state.lastResults[0].homeLineup[0].slot).toBe('CB');
    expect(state.lastResults[0].awayLineup[0].slot).toBe('ST');
    expect(state.scouting.assignments[0].filters.position).toBe('CB');
    expect(state.windowWishes).toEqual(['CB', 'GK']);
    expect(state.clubs[1].name).toBe('CD Town');
    expect(state.clubs[1].history[0].position).toBe(3);
  });
});
