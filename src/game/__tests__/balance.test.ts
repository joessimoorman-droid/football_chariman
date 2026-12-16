// The long balance run: every nation plays 15 seasons with a chairman who
// never touches anything, and the run reports how each tier's quality, the
// gap to its best clubs, wages and the first season's money look along the way.
//
// It takes minutes, so it only runs when asked: `npm run balance`.
// The report prints to the console: a line per nation, then everything as
// JSON on a line that starts with BALANCE-REPORT.

import { describe, expect, it } from 'vitest';
import { beginNextSeason, playWeek, startSeason } from '../engine';
import { NATIONS, NATION_IDS, nationStars } from '../nations';
import { createWorld, PRESETS } from '../worldgen';
import type { GameState, NationId, Player } from '../types';

// VITE_BALANCE=1 turns the run on; VITE_BALANCE_SEASONS shortens it.
const ON = Boolean(import.meta.env.VITE_BALANCE);
const SEASONS = Number(import.meta.env.VITE_BALANCE_SEASONS ?? 15);
const MARKS = [1, 5, 10, 15].filter((s) => s <= SEASONS);

interface TierRow {
  /** Average of the clubs' best eleven. */
  mean: number;
  /** How far the clubs lie apart (standard deviation of their best eleven). */
  sd: number;
  /** The best club's lead over the tier average. */
  top: number;
  /** Average weekly wage of a player in the tier. */
  wage: number;
}

interface NationReport {
  stars: number;
  strength: number;
  money: number;
  /** Where the player's first eleven stands in its group of the fifth tier, and the squad's weekly wages. */
  start: { ownEleven: number; groupMean: number; groupBest: number; betterRivals: number; wageBill: number };
  /** The first season of a chairman who does nothing: where it ended and the money. */
  firstSeason: { income: number; spend: number; wages: number; position: number };
  /** Tier rows at the start of the marked seasons. */
  marks: Record<number, Record<number, TierRow>>;
}

function round(n: number, d = 1): number {
  return Math.round(n * 10 ** d) / 10 ** d;
}

function squads(state: GameState): Map<number, Player[]> {
  const m = new Map<number, Player[]>();
  for (const p of Object.values(state.players)) {
    if (!p.clubId) continue;
    const s = m.get(p.clubId);
    if (s) s.push(p);
    else m.set(p.clubId, [p]);
  }
  return m;
}

function bestEleven(squad: Player[]): number {
  const top = squad.map((p) => p.rating).sort((a, b) => b - a).slice(0, 11);
  return top.reduce((a, b) => a + b, 0) / Math.max(1, top.length);
}

/** One row per tier, without the player's own club (nobody runs it here). */
function tierRows(state: GameState): Record<number, TierRow> {
  const idx = squads(state);
  const out: Record<number, TierRow> = {};
  for (let tier = 1; tier <= 5; tier++) {
    const clubs = state.groups.filter((g) => g.tier === tier).flatMap((g) => g.clubIds).filter((id) => !state.clubs[id].isPlayer);
    const power = clubs.map((id) => bestEleven(idx.get(id) ?? []));
    const mean = power.reduce((a, b) => a + b, 0) / power.length;
    const sd = Math.sqrt(power.reduce((a, b) => a + (b - mean) ** 2, 0) / power.length);
    const wages = clubs.flatMap((id) => (idx.get(id) ?? []).map((p) => p.wage));
    out[tier] = { mean: round(mean), sd: round(sd), top: round(Math.max(...power) - mean), wage: Math.round(wages.reduce((a, b) => a + b, 0) / wages.length) };
  }
  return out;
}

function newGame(nation: NationId, seed: number): GameState {
  const state = createWorld({
    seed, slot: 1, nation, clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(state);
  return state;
}

describe.skipIf(!ON)('balance over 15 seasons', () => {
  const report: Record<string, NationReport> = {};

  for (const id of NATION_IDS) {
    it(`${id}: tiers stay in order for ${SEASONS} seasons`, { timeout: 600_000 }, () => {
      const state = newGame(id, 2026);
      const idx = squads(state);
      const own = Object.values(state.clubs).find((c) => c.isPlayer)!;
      const rivals = state.groups.find((g) => g.clubIds.includes(own.id))!.clubIds.filter((c) => c !== own.id).map((c) => bestEleven(idx.get(c) ?? []));
      const start = {
        ownEleven: round(bestEleven(idx.get(own.id) ?? [])),
        groupMean: round(rivals.reduce((a, b) => a + b, 0) / rivals.length),
        groupBest: round(Math.max(...rivals)),
        betterRivals: rivals.filter((r) => r > bestEleven(idx.get(own.id) ?? [])).length,
        wageBill: (idx.get(own.id) ?? []).reduce((a, p) => a + p.wage, 0),
      };
      const marks: Record<number, Record<number, TierRow>> = {};
      let firstSeason: NationReport['firstSeason'] = { income: 0, spend: 0, wages: 0, position: 0 };

      for (let s = 1; s <= SEASONS; s++) {
        if (MARKS.includes(s)) marks[s] = tierRows(state);
        while (state.phase === 'season') playWeek(state);
        if (s === 1) {
          const f = own.finances.season;
          const income = Object.values(f).filter((v) => v > 0).reduce((a, b) => a + b, 0);
          const spend = -Object.values(f).filter((v) => v < 0).reduce((a, b) => a + b, 0);
          const wages = -Object.entries(f).filter(([k]) => /wage/i.test(k)).reduce((a, [, v]) => a + v, 0);
          firstSeason = { income: Math.round(income), spend: Math.round(spend), wages: Math.round(wages), position: state.lastSeasonSummary?.position ?? 0 };
        }
        beginNextSeason(state);
      }

      const first = marks[1];
      const last = marks[MARKS[MARKS.length - 1]];
      report[id] = { stars: nationStars(id), strength: NATIONS[id].strength, money: NATIONS[id].money, start, firstSeason, marks };

      // Tiers stay in order. How far each tier's level moves over the run is in the report:
      // today every tier climbs about ten points, the same in every nation.
      for (let tier = 1; tier < 5; tier++) {
        expect(first[tier].mean, `${id} tier ${tier} above tier ${tier + 1} at the start`).toBeGreaterThan(first[tier + 1].mean + 3);
        expect(last[tier].mean, `${id} tier ${tier} above tier ${tier + 1} at the end`).toBeGreaterThan(last[tier + 1].mean + 3);
      }
    });
  }

  it('writes the report', () => {
    const lines: string[] = [];
    for (const [id, r] of Object.entries(report)) {
      const m = r.marks;
      const end = MARKS[MARKS.length - 1];
      lines.push(
        `${id} ${'★'.repeat(r.stars).padEnd(5)} str ${String(r.strength).padStart(2)} | start: own ${r.start.ownEleven} group ${r.start.groupMean} best ${r.start.groupBest} better ${r.start.betterRivals} bill ${r.start.wageBill}` +
          ` | s1: pos ${r.firstSeason.position} income ${r.firstSeason.income} wages ${r.firstSeason.wages} net ${r.firstSeason.income - r.firstSeason.spend}` +
          ` | T1 ${m[1][1].mean}±${m[1][1].sd} top+${m[1][1].top} → ${m[end][1].mean}±${m[end][1].sd} top+${m[end][1].top}` +
          ` | T5 ${m[1][5].mean}±${m[1][5].sd} top+${m[1][5].top} → ${m[end][5].mean}±${m[end][5].sd} top+${m[end][5].top}` +
          ` | wage T1 ${m[1][1].wage}→${m[end][1].wage} T5 ${m[1][5].wage}→${m[end][5].wage}`,
      );
    }
    console.log(lines.join('\n'));
    console.log(`BALANCE-REPORT ${JSON.stringify(report)}`);
    expect(Object.keys(report).length).toBe(NATION_IDS.length);
  });
});
