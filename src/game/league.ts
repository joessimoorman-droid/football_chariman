import { NATIONS, type TierRule } from './nations';
import type { Rng } from './rng';
import type { Fixture, LeagueGroup, NationId, TableRow } from './types';

export const PRESEASON_WEEKS = 2;

/**
 * Round robin (circle method) played `meet` times over, spread over the season's
 * league weeks. Each cycle swaps home and away, so a club gets every opponent
 * at home in one cycle and away in the next; with an odd number of meetings the
 * last cycle's home games are shared out as evenly as the pairings allow.
 */
export function makeFixtures(rng: Rng, clubIds: number[], leagueWeeks: number, nextId: () => number, meet = 2): Fixture[] {
  const ids = rng.shuffle([...clubIds]);
  if (ids.length % 2 === 1) ids.push(-1); // bye
  const n = ids.length;
  const rounds: [number, number][][] = [];
  const rot = [...ids];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = rot[i];
      const b = rot[n - 1 - i];
      // Alternate home and away so nobody gets long home or away runs.
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    rot.splice(1, 0, rot.pop()!);
  }
  const swapped = rounds.map((pairs) => pairs.map(([a, b]) => [b, a] as [number, number]));
  const all: [number, number][][] = [];
  for (let c = 0; c < meet; c++) all.push(...(c % 2 === 0 ? rounds : swapped));
  const total = all.length;
  const fixtures: Fixture[] = [];
  all.forEach((pairs, md) => {
    const week = PRESEASON_WEEKS + Math.floor((md * leagueWeeks) / total);
    for (const [home, away] of pairs) {
      if (home === -1 || away === -1) continue;
      fixtures.push({ id: nextId(), week, home, away, played: false });
    }
  });
  return fixtures;
}

export function computeTable(group: LeagueGroup, clubNames?: Record<number, string>): TableRow[] {
  const rows = new Map<number, TableRow>();
  for (const id of group.clubIds) rows.set(id, { clubId: id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, form: [] });
  const played = group.fixtures.filter((f) => f.played).sort((a, b) => a.week - b.week);
  for (const f of played) {
    const h = rows.get(f.home);
    const a = rows.get(f.away);
    if (!h || !a) continue;
    const hg = f.homeGoals ?? 0;
    const ag = f.awayGoals ?? 0;
    h.played++;
    a.played++;
    h.gf += hg;
    h.ga += ag;
    a.gf += ag;
    a.ga += hg;
    if (hg > ag) {
      h.won++; a.lost++; h.points += 3;
      h.form.push('W'); a.form.push('L');
    } else if (hg < ag) {
      a.won++; h.lost++; a.points += 3;
      a.form.push('W'); h.form.push('L');
    } else {
      h.drawn++; a.drawn++; h.points++; a.points++;
      h.form.push('D'); a.form.push('D');
    }
  }
  const list = [...rows.values()];
  for (const r of list) r.form = r.form.slice(-5);
  list.sort(
    (x, y) =>
      y.points - x.points ||
      y.gf - y.ga - (x.gf - x.ga) ||
      y.gf - x.gf ||
      (clubNames ? (clubNames[x.clubId] ?? '').localeCompare(clubNames[y.clubId] ?? '') : x.clubId - y.clubId),
  );
  return list;
}

export function tierRule(nation: NationId, tier: number): TierRule {
  return NATIONS[nation].tiers[tier - 1];
}

export type Zone = 'champion' | 'promotion' | 'playoff' | 'vsUpper' | 'defend' | 'relegation' | null;

/**
 * Colour band for a table position. Relegation across groups is decided at
 * season end, so for grouped tiers the shown zone is the bottom places of
 * each group as an estimate.
 */
export function zoneFor(nation: NationId, tier: number, position: number, groupSize: number): Zone {
  const rule = tierRule(nation, tier);
  const groups = rule.groupNames.length;
  if (tier === 1 && position === 1) return 'champion';
  if (rule.upDirect > 0 && position <= rule.upDirect) return 'promotion';
  if (rule.playoff && position >= rule.playoff.from && position <= rule.playoff.to) return 'playoff';
  if (rule.vsUpper?.lowerPos === position) return 'vsUpper';
  const below = NATIONS[nation].tiers[tier];
  if (below?.vsUpper?.upperPos === position) return 'defend';
  const downPerGroup = Math.ceil(rule.down / groups);
  if (rule.down > 0 && position > groupSize - downPerGroup) return 'relegation';
  return null;
}
