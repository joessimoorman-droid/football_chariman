import { teamChemistry } from './chemistry';
import { MATCH, SQUAD } from './config';
import { effectiveRating, lineupRating, pickLineup, type Lineup } from './lineup';
import { lineOf } from './positions';
import { shortPlayerName } from './players';
import type { Rng } from './rng';
import type { Bond, Club, LineupEntry, Manager, MatchEvent, MatchResult, Player, StrengthBreakdown } from './types';

export interface Side {
  club: Club;
  manager: Manager;
  squad: Player[];
  lineup: Lineup;
  /** Friendships and feuds, kept only for the player club. */
  bonds?: Bond[];
}

export function prepareSide(club: Club, manager: Manager, squad: Player[], bonds?: Bond[]): Side {
  return { club, manager, squad, lineup: pickLineup(squad, manager), ...(bonds?.length ? { bonds } : {}) };
}

/** Team strength on a 0-100 scale, built from the weighted factors in config. */
export function strength(side: Side, players: Record<number, Player>, home: boolean, homeExtra = 0): StrengthBreakdown {
  const xi = side.lineup.starters.map((e) => players[e.playerId]);
  const rating = lineupRating(side.lineup.starters, players);
  const chemistry = teamChemistry(xi, side.squad, side.manager, side.bonds);
  const naturalShare = side.lineup.starters.filter((e) => players[e.playerId].positions.includes(e.slot)).length / 11;
  const manager = side.manager.quality * (0.9 + 0.1 * naturalShare);
  const morale = xi.length ? xi.reduce((s, p) => s + p.morale, 0) / xi.length : 50;
  const moraleHome = 0.78 * morale + (home ? MATCH.homeBonus + homeExtra : 0);
  const w = MATCH.weights;
  const total = w.rating * rating + w.chemistry * chemistry + w.manager * manager + w.moraleHome * moraleHome;
  return { rating, chemistry, manager, moraleHome, total };
}

interface LiveSide {
  side: Side;
  key: 'home' | 'away';
  onPitch: LineupEntry[];
  bench: number[];
  subsLeft: number;
  /** An outfield player is standing in goal. */
  makeshiftKeeper: boolean;
  yellows: Map<number, number>;
  goals: Map<number, number>;
  assists: Map<number, number>;
  lambda: number;
}

function scorerWeight(slot: LineupEntry['slot'], p: Player): number {
  const line = lineOf(slot);
  let w = line === 'ATT' ? 5 : line === 'MID' ? (slot === 'CAM' ? 3.5 : 2) : line === 'DEF' ? 0.6 : 0.002;
  w *= Math.pow(p.rating / 50, 2);
  if (p.traits.includes('Big game player')) w *= 1.15;
  return w;
}

function assistWeight(slot: LineupEntry['slot'], p: Player): number {
  const line = lineOf(slot);
  const w = line === 'MID' ? 4 : line === 'ATT' ? 3 : line === 'DEF' ? 1.2 : 0.1;
  return w * (p.rating / 50);
}

const STOPPAGE = 4;

/**
 * Simulate a match minute by minute. Goals come from each side's expected
 * goals, which depend on the gap in strength. Red cards and injuries change
 * the rest of the match.
 */
export function simulateMatch(
  rng: Rng,
  players: Record<number, Player>,
  home: Side,
  away: Side,
  meta: { fixtureId: number; groupId: string; week: number; attendance: number; neutral?: boolean; homeExtra?: number },
): MatchResult {
  const hs = strength(home, players, !meta.neutral, meta.homeExtra ?? 0);
  const as = strength(away, players, false);
  const gap = hs.total - as.total + rng.normal() * MATCH.luck;
  const clampG = (g: number) => Math.max(MATCH.minGoals, Math.min(MATCH.maxGoals, g));
  const lambdaHome = clampG(MATCH.baseGoals * Math.exp(MATCH.gapSensitivity * gap));
  const lambdaAway = clampG(MATCH.baseGoals * Math.exp(-MATCH.gapSensitivity * gap));

  const live = (side: Side, key: 'home' | 'away', lambda: number): LiveSide => ({
    side,
    key,
    onPitch: side.lineup.starters.map((e) => ({ ...e })),
    bench: [...side.lineup.bench],
    subsLeft: 5,
    makeshiftKeeper: false,
    yellows: new Map(),
    goals: new Map(),
    assists: new Map(),
    lambda,
  });
  const H = live(home, 'home', lambdaHome);
  const A = live(away, 'away', lambdaAway);
  const events: MatchEvent[] = [];
  const subsHome: number[] = [];
  const subsAway: number[] = [];
  const minutesPlayed = new Map<number, number>();
  const injured = new Set<number>();
  const allEntries: LineupEntry[] = [];
  const sentOffIds = new Set<number>();

  const total = 90 + STOPPAGE;
  const subMinutes = [rng.int(55, 65), rng.int(66, 75), rng.int(76, 85)];

  const removeFromPitch = (s: LiveSide, playerId: number, minute: number) => {
    s.onPitch = s.onPitch.filter((e) => e.playerId !== playerId);
    minutesPlayed.set(playerId, minute);
  };

  const isKeeper = (id: number) => players[id].positions.includes('GK');

  /**
   * After the keeper leaves without a like-for-like change, put someone in
   * goal: the bench keeper for an outfield player if a sub is left, otherwise
   * the outfield player best suited to it.
   */
  const coverGoal = (s: LiveSide, minute: number, shownMinute: number) => {
    if (s.onPitch.some((e) => e.slot === 'GK')) return;
    const outfield = s.onPitch.filter((e) => e.slot !== 'GK');
    if (outfield.length === 0) return;
    const benchKeeper = s.bench.find(isKeeper);
    if (s.subsLeft > 0 && benchKeeper !== undefined) {
      // The weakest attacker (or weakest outfield player) makes way.
      const attackers = outfield.filter((e) => lineOf(e.slot) === 'ATT');
      const pool = attackers.length ? attackers : outfield;
      const out = pool.reduce((a, b) => (effectiveRating(players[b.playerId], b.slot) < effectiveRating(players[a.playerId], a.slot) ? b : a));
      s.bench = s.bench.filter((id) => id !== benchKeeper);
      s.subsLeft--;
      minutesPlayed.set(out.playerId, minute);
      const outId = out.playerId;
      out.playerId = benchKeeper;
      out.slot = 'GK';
      allEntries.push({ playerId: benchKeeper, slot: 'GK' });
      (s.key === 'home' ? subsHome : subsAway).push(benchKeeper);
      events.push({
        minute: shownMinute,
        type: 'sub',
        side: s.key,
        playerId: outId,
        otherPlayerId: benchKeeper,
        text: `${shortPlayerName(players[benchKeeper])} comes on in goal for ${shortPlayerName(players[outId])}`,
      });
      return;
    }
    const stand = outfield.reduce((a, b) => (effectiveRating(players[b.playerId], 'GK') > effectiveRating(players[a.playerId], 'GK') ? b : a));
    stand.slot = 'GK';
    s.makeshiftKeeper = !isKeeper(stand.playerId);
    events.push({
      minute: shownMinute,
      type: 'keeper',
      side: s.key,
      playerId: stand.playerId,
      text: s.makeshiftKeeper ? `No keeper left: ${shortPlayerName(players[stand.playerId])} goes in goal` : `${shortPlayerName(players[stand.playerId])} goes in goal`,
    });
  };

  const makeSub = (s: LiveSide, outId: number, minute: number, reason: 'tactical' | 'injury') => {
    if (s.subsLeft <= 0 || s.bench.length === 0) {
      if (reason === 'injury') {
        removeFromPitch(s, outId, minute);
        coverGoal(s, minute, Math.min(minute, 90));
      }
      return;
    }
    const outEntry = s.onPitch.find((e) => e.playerId === outId);
    if (!outEntry) return;
    // Best bench option for the slot.
    let bestIdx = 0;
    let best = -1;
    s.bench.forEach((id, i) => {
      const r = effectiveRating(players[id], outEntry.slot);
      if (r > best) [best, bestIdx] = [r, i];
    });
    const inId = s.bench.splice(bestIdx, 1)[0];
    s.subsLeft--;
    if (outEntry.slot === 'GK') s.makeshiftKeeper = !isKeeper(inId);
    minutesPlayed.set(outId, minute);
    outEntry.playerId = inId;
    const entry: LineupEntry = { playerId: inId, slot: outEntry.slot };
    allEntries.push(entry);
    (s.key === 'home' ? subsHome : subsAway).push(inId);
    events.push({
      minute,
      type: 'sub',
      side: s.key,
      playerId: outId,
      otherPlayerId: inId,
      text: `${shortPlayerName(players[inId])} on for ${shortPlayerName(players[outId])}`,
    });
  };

  const pickWeighted = (entries: LineupEntry[], weight: (e: LineupEntry) => number): LineupEntry | undefined => {
    if (entries.length === 0) return undefined;
    return rng.weighted(entries, entries.map(weight));
  };

  for (const s of [H, A]) for (const e of s.onPitch) allEntries.push({ ...e });

  for (let minute = 1; minute <= total; minute++) {
    for (const s of [H, A]) {
      const opp = s === H ? A : H;
      // Playing a man short costs goals at both ends; an outfield player in goal costs more.
      const manPenalty =
        Math.pow(MATCH.shortHandedAttack, 11 - s.onPitch.length) *
        Math.pow(MATCH.shortHandedDefence, 11 - opp.onPitch.length) *
        (opp.makeshiftKeeper ? MATCH.makeshiftKeeper : 1);
      const shownMinute = Math.min(minute, 90);

      // Goals.
      if (rng.chance((s.lambda / total) * manPenalty)) {
        const scorer = pickWeighted(s.onPitch, (e) => scorerWeight(e.slot, players[e.playerId]));
        if (scorer) {
          if (rng.chance(MATCH.disallowedShare)) {
            events.push({ minute: shownMinute, type: 'disallowed', side: s.key, playerId: scorer.playerId, text: `${shortPlayerName(players[scorer.playerId])} scores, but it's ruled out` });
          } else {
            const helpers = s.onPitch.filter((e) => e.playerId !== scorer.playerId);
            const assist = rng.chance(0.7) ? pickWeighted(helpers, (e) => assistWeight(e.slot, players[e.playerId])) : undefined;
            s.goals.set(scorer.playerId, (s.goals.get(scorer.playerId) ?? 0) + 1);
            if (assist) s.assists.set(assist.playerId, (s.assists.get(assist.playerId) ?? 0) + 1);
            events.push({
              minute: shownMinute,
              type: 'goal',
              side: s.key,
              playerId: scorer.playerId,
              assistId: assist?.playerId,
              text: `Goal! ${shortPlayerName(players[scorer.playerId])}` + (assist ? ` (assist ${shortPlayerName(players[assist.playerId])})` : ''),
            });
          }
        }
      }

      // Bookings.
      if (rng.chance(MATCH.yellowsPerTeam / total)) {
        const e = pickWeighted(
          s.onPitch,
          (x) =>
            (lineOf(x.slot) === 'DEF' || x.slot === 'CDM' ? 2 : 1) *
            (players[x.playerId].personality === 'Hothead' ? 2 : 1) *
            (s.yellows.has(x.playerId) ? MATCH.bookedCaution : 1),
        );
        if (e) {
          const count = (s.yellows.get(e.playerId) ?? 0) + 1;
          s.yellows.set(e.playerId, count);
          if (count >= 2) {
            events.push({ minute: shownMinute, type: 'red', side: s.key, playerId: e.playerId, secondYellow: true, text: `Second yellow: ${shortPlayerName(players[e.playerId])} is sent off` });
            sentOffIds.add(e.playerId);
            removeFromPitch(s, e.playerId, minute);
            coverGoal(s, minute, shownMinute);
          } else {
            events.push({ minute: shownMinute, type: 'yellow', side: s.key, playerId: e.playerId, text: `Yellow card for ${shortPlayerName(players[e.playerId])}` });
          }
        }
      }
      if (rng.chance(MATCH.redChance / total)) {
        const e = pickWeighted(s.onPitch, (x) => (x.slot === 'GK' ? 0.2 : 1) * (players[x.playerId].personality === 'Hothead' ? 3 : 1));
        if (e) {
          events.push({ minute: shownMinute, type: 'red', side: s.key, playerId: e.playerId, text: `Straight red card for ${shortPlayerName(players[e.playerId])}` });
          sentOffIds.add(e.playerId);
          removeFromPitch(s, e.playerId, minute);
          coverGoal(s, minute, shownMinute);
        }
      }

      // Injuries.
      if (rng.chance(MATCH.injuryChance / total)) {
        const e = pickWeighted(s.onPitch, (x) => {
          const p = players[x.playerId];
          return (p.traits.includes('Injury prone') ? 2.5 : 1) * (p.traits.includes('Iron man') ? 0.3 : 1) * (1.4 - p.fitness / 100);
        });
        if (e && !injured.has(e.playerId)) {
          injured.add(e.playerId);
          events.push({ minute: shownMinute, type: 'injury', side: s.key, playerId: e.playerId, text: `${shortPlayerName(players[e.playerId])} is injured` });
          makeSub(s, e.playerId, minute, 'injury');
        }
      }

      // Planned substitutions: tired or poor players make way.
      if (subMinutes.includes(minute) && s.subsLeft > 2) {
        const candidates = s.onPitch
          .filter((e) => e.slot !== 'GK')
          .sort((a, b) => players[a.playerId].fitness - players[b.playerId].fitness);
        const out = candidates[0];
        if (out && s.bench.length > 0) makeSub(s, out.playerId, minute, 'tactical');
      }
    }
  }

  for (const s of [H, A]) for (const e of s.onPitch) if (!minutesPlayed.has(e.playerId)) minutesPlayed.set(e.playerId, 90);

  const homeGoals = [...H.goals.values()].reduce((a, b) => a + b, 0);
  const awayGoals = [...A.goals.values()].reduce((a, b) => a + b, 0);

  // Player match ratings.
  const rate = (s: LiveSide, entry: LineupEntry, conceded: number, scored: number): number => {
    const p = players[entry.playerId];
    const mins = minutesPlayed.get(p.id) ?? 0;
    let r = 6.2;
    r += (s.goals.get(p.id) ?? 0) * 1.0 + (s.assists.get(p.id) ?? 0) * 0.6;
    if (scored > conceded) r += 0.5;
    else if (scored < conceded) r -= 0.4;
    const line = lineOf(entry.slot);
    if ((line === 'DEF' || line === 'GK') && conceded === 0 && mins >= 60) r += 0.7;
    if (line === 'DEF' || line === 'GK') r -= Math.max(0, conceded - 1) * 0.3;
    if ((s.yellows.get(p.id) ?? 0) > 0) r -= 0.3;
    if (sentOffIds.has(p.id)) r -= 1.5;
    r += (effectiveRating(p, entry.slot) - 55) / 30;
    r += rng.normal() * 0.45;
    if (mins < 20) r = 6 + (r - 6) * 0.4;
    return Math.round(Math.max(3, Math.min(10, r)) * 10) / 10;
  };

  const buildLineup = (s: LiveSide, conceded: number, scored: number): LineupEntry[] => {
    const ids = new Set<number>([...s.side.lineup.starters.map((e) => e.playerId), ...(s.key === 'home' ? subsHome : subsAway)]);
    return allEntries
      .filter((e) => ids.has(e.playerId))
      .filter((e, i, arr) => arr.findIndex((x) => x.playerId === e.playerId) === i)
      .map((e) => ({ ...e, rating: rate(s, e, conceded, scored) }));
  };

  events.sort((a, b) => a.minute - b.minute);

  return {
    fixtureId: meta.fixtureId,
    groupId: meta.groupId,
    week: meta.week,
    home: home.club.id,
    away: away.club.id,
    homeGoals,
    awayGoals,
    events,
    homeLineup: buildLineup(H, awayGoals, homeGoals),
    awayLineup: buildLineup(A, homeGoals, awayGoals),
    homeSubs: subsHome,
    awaySubs: subsAway,
    attendance: meta.attendance,
    homeStrength: hs,
    awayStrength: as,
    minutes: Object.fromEntries(minutesPlayed),
  };
}

/** Apply a played match to the players: fitness, cards, bans, injuries, stats, morale. */
export function applyMatchToPlayers(rng: Rng, result: MatchResult, players: Record<number, Player>, homeSquad: Player[], awaySquad: Player[]): void {
  const minutes = result.minutes ?? {};
  // Banned players serve one match of their ban.
  for (const p of [...homeSquad, ...awaySquad]) if (p.banMatches > 0) p.banMatches--;

  const sides: ['home' | 'away', LineupEntry[], number, number][] = [
    ['home', result.homeLineup, result.homeGoals, result.awayGoals],
    ['away', result.awayLineup, result.awayGoals, result.homeGoals],
  ];
  for (const [, lineup, scored, conceded] of sides) {
    for (const e of lineup) {
      const p = players[e.playerId];
      const mins = minutes[p.id] ?? 90;
      p.fitness = Math.max(30, p.fitness - SQUAD.fitnessCost * (mins / 90) * (p.traits.includes('Iron man') ? 0.7 : 1));
      p.seasonApps++;
      p.seasonRatingSum += e.rating ?? 6;
      p.recentStarts += mins >= 45 ? 1 : 0.4;
      const moraleShift = scored > conceded ? 5 : scored < conceded ? -5 : 0;
      p.morale = Math.max(5, Math.min(100, p.morale + moraleShift));
    }
  }
  for (const ev of result.events) {
    const p = players[ev.playerId];
    if (!p) continue;
    if (ev.type === 'goal') {
      p.seasonGoals++;
      if (ev.assistId !== undefined) players[ev.assistId].seasonAssists++;
    } else if (ev.type === 'yellow') {
      p.yellows++;
      if (p.yellows % SQUAD.yellowBanEvery === 0) p.banMatches += 1;
    } else if (ev.type === 'red') {
      // Two yellows: one match. A straight red: usually one, sometimes three for violent conduct.
      const secondYellow = ev.secondYellow ?? ev.text.startsWith('Second yellow');
      p.banMatches += secondYellow ? 1 : rng.weighted([1, 3], [3, 1]);
    } else if (ev.type === 'injury') {
      const weeks = rng.weighted([1, 2, 3, 4, 6, 10, 16], [30, 25, 15, 12, 9, 6, 3]);
      // +1 because the weekly tick runs straight after the match.
      p.injuryWeeks = Math.max(p.injuryWeeks, weeks * (p.traits.includes('Injury prone') ? 1.5 : 1) + 1);
      p.injuryWeeks = Math.round(p.injuryWeeks);
    }
  }
}
