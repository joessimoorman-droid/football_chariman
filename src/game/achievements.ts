// Achievements: goals earned once per chairman, in any career, and kept for
// good. Every achievement lives in this file: its name, how to earn it and the
// check that says it has been earned.
//
// Every difficulty counts: only the achievements that name a difficulty need
// it. A career keeps the ones it earned in state.achievements; the chairman
// profile (profile.ts) keeps them across careers. Checks only read the game
// state, so they can run after every week and every action, and a goal for a
// later scenario can use the same conditions.

import { computeTable } from './league';
import { NATION_IDS, NATIONS } from './nations';
import type { CareerAchievements, Club, FinanceSeason, GameState, MatchResult, NationId, Player } from './types';

export type AchievementGroup = 'First steps' | 'Climbing' | 'Nations' | 'Matches' | 'Squad' | 'Money' | 'Boardroom' | 'Nation titles';

export const ACHIEVEMENT_GROUPS: AchievementGroup[] = ['First steps', 'Climbing', 'Nations', 'Matches', 'Squad', 'Money', 'Boardroom', 'Nation titles'];

/** One finished league season of the chairman's club. */
export interface SeasonLine {
  season: number;
  tier: number;
  position: number;
  /** 'pending' while the playoffs still decide it. */
  outcome: 'promoted' | 'relegated' | 'stayed' | 'champions' | 'pending';
}

/** What the career checks look at, worked out once per check run. */
export interface CareerFacts {
  state: GameState;
  kept: CareerAchievements;
  club: Club;
  /** The tier the club plays in now. */
  tier: number;
  /** Finished seasons, oldest first. */
  seasons: SeasonLine[];
  /** First-team players at the club, not out on loan. */
  squad: Player[];
  /** Finished seasons whose money is final (the summer after them is over). */
  money: FinanceSeason[];
  /** The club's league record this season. */
  league: { position: number; size: number; played: number; lost: number; games: number };
}

/** What the profile checks look at: top-tier titles by nation and by the difficulty they were won on. */
export interface ProfileFacts {
  /** Every nation in the game. */
  nations: string[];
  /** Nations with a top-tier title on any difficulty. */
  titles: string[];
  /** Nations with a top-tier title on Normal or Hard. */
  normalTitles: string[];
  /** Nations with a top-tier title on Hard. */
  hardTitles: string[];
}

export interface Achievement {
  id: string;
  group: AchievementGroup;
  name: string;
  /** How to earn it. */
  how: string;
  /** Earned inside a career, from the game as it stands. */
  career?: (f: CareerFacts) => boolean;
  /** Earned across careers, from the chairman profile. */
  profile?: (p: ProfileFacts) => boolean;
  /** Earned at a set moment instead of by a check (see noteMatch). */
  moment?: true;
  /** For a nation's title achievements: the nation, and the lowest difficulty that earns it. */
  nation?: NationId;
  level?: 'Easy' | 'Normal';
}

const MILLION = 1_000_000;

const promoted = (s: SeasonLine) => s.outcome === 'promoted';
const champions = (s: SeasonLine) => s.outcome === 'champions';
const profit = (h: FinanceSeason) => h.income > h.spend;

/** True when `test` holds for `n` entries in a row somewhere in the list. */
function inARow<T>(list: T[], n: number, test: (x: T) => boolean): boolean {
  let run = 0;
  for (const x of list) {
    run = test(x) ? run + 1 : 0;
    if (run >= n) return true;
  }
  return false;
}

/** Appearances and goals for the club: finished seasons plus the one under way. */
function clubTotals(f: CareerFacts): { apps: number; goals: number }[] {
  const past = f.state.record?.players ?? {};
  const out = new Map<number, { apps: number; goals: number }>();
  for (const [id, t] of Object.entries(past)) out.set(Number(id), { apps: t.apps, goals: t.goals });
  for (const p of f.squad) {
    const t = out.get(p.id) ?? { apps: 0, goals: 0 };
    out.set(p.id, { apps: t.apps + p.seasonApps, goals: t.goals + p.seasonGoals });
  }
  return [...out.values()];
}

/** Clubs the chairman's club has knocked out of this season's domestic cup, as the gap in tiers (2 = two tiers above). */
function cupScalps(f: CareerFacts): number[] {
  const me = f.state.playerClubId;
  const cup = f.state.cup;
  if (!cup || cup.season !== f.state.season) return [];
  const out: number[] = [];
  for (const round of cup.rounds) {
    for (const t of round.ties) {
      if (t.winner !== me) continue;
      const opponent = t.home === me ? t.away : t.home;
      const g = f.state.groups.find((x) => x.clubIds.includes(opponent));
      if (g) out.push(f.tier - g.tier);
    }
  }
  return out;
}

/** The achievements that are the same whichever nations the game has. */
const GENERAL: Achievement[] = [
  // ---------- First steps ----------
  { id: 'up_we_go', group: 'First steps', name: 'Up we go', how: 'Win a first promotion.', career: (f) => f.seasons.some(promoted) },
  {
    id: 'silverware', group: 'First steps', name: 'Silverware', how: 'Win any trophy: a league title or a cup.',
    career: (f) => f.state.trophies.some((t) => !t.startsWith('Promotion')),
  },
  { id: 'in_the_black', group: 'First steps', name: 'In the black', how: 'Finish a season with a profit.', career: (f) => f.money.some(profit) },
  {
    id: 'one_of_our_own', group: 'First steps', name: 'One of our own', how: 'Give a player from your academy a first-team match.',
    career: (f) => f.squad.some((p) => p.homegrown && p.seasonApps > 0),
  },

  // ---------- Climbing ----------
  {
    id: 'back_to_back', group: 'Climbing', name: 'Back to back', how: 'Win promotion two seasons in a row.',
    career: (f) => inARow(f.seasons, 2, promoted),
  },
  {
    id: 'top_flight', group: 'Climbing', name: 'Top flight', how: 'Reach the top tier.',
    career: (f) => f.tier === 1 || f.seasons.some((s) => promoted(s) && s.tier === 2),
  },
  { id: 'champions', group: 'Climbing', name: 'Champions', how: 'Win the top-tier title.', career: (f) => f.seasons.some(champions) },
  {
    id: 'rocket', group: 'Climbing', name: 'Rocket', how: 'Go from tier 5 to the top tier in six seasons or fewer.',
    career: (f) => f.seasons[0]?.tier === 5 && f.seasons.slice(0, 6).some((s) => promoted(s) && s.tier === 2),
  },
  {
    id: 'the_double', group: 'Climbing', name: 'The double', how: 'Win the top-tier title and the domestic cup in one season.',
    career: (f) => {
      const last = f.seasons[f.seasons.length - 1];
      const cup = f.state.cup;
      return !!last && champions(last) && !!cup && cup.season === last.season && cup.winner === f.state.playerClubId;
    },
  },
  { id: 'kings_of_the_continent', group: 'Climbing', name: 'Kings of the continent', how: 'Win the Continental Champions Cup.', career: (f) => !!f.state.victory },
  { id: 'the_dynasty', group: 'Climbing', name: 'The dynasty', how: 'Win three top-tier titles in a row.', career: (f) => inARow(f.seasons, 3, champions) },

  // ---------- Nations: earned across careers ----------
  { id: 'second_home', group: 'Nations', name: 'Second home', how: 'Win the top-tier title in two nations.', profile: (p) => p.titles.length >= 2 },
  { id: 'well_travelled', group: 'Nations', name: 'Well travelled', how: 'Win the top-tier title in four nations.', profile: (p) => p.titles.length >= 4 },
  {
    id: 'around_the_world', group: 'Nations', name: 'Around the world', how: 'Win the top-tier title in every nation.',
    profile: (p) => p.nations.length > 0 && p.nations.every((n) => p.titles.includes(n)),
  },
  { id: 'the_hard_way', group: 'Nations', name: 'The hard way', how: 'Win a top-tier title on Hard.', profile: (p) => p.hardTitles.length >= 1 },
  {
    id: 'nothing_left_to_prove', group: 'Nations', name: 'Nothing left to prove', how: 'Win the top-tier title on Hard in every nation.',
    profile: (p) => p.nations.length > 0 && p.nations.every((n) => p.hardTitles.includes(n)),
  },

  // ---------- Matches ----------
  {
    id: 'the_invincibles', group: 'Matches', name: 'The invincibles', how: 'Finish a league season unbeaten.',
    career: (f) => f.state.phase === 'seasonEnd' && f.league.games > 0 && f.league.played === f.league.games && f.league.lost === 0,
  },
  {
    id: 'giant_killers', group: 'Matches', name: 'Giant killers', how: 'Knock a club from two or more tiers above out of the domestic cup.',
    career: (f) => cupScalps(f).some((gap) => gap >= 2),
  },
  {
    id: 'seventh_heaven', group: 'Matches', name: 'Seventh heaven', how: 'Win a match by seven goals or more.',
    career: (f) => {
      const w = f.state.record?.biggestWin;
      return !!w && w.us - w.them >= 7;
    },
  },
  {
    id: 'the_great_escape', group: 'Matches', name: 'The great escape', how: 'Stay up after being bottom of the league at the halfway point.',
    career: (f) =>
      f.seasons.some(
        (s) =>
          s.season === f.kept.bottomAtHalfway &&
          s.outcome !== 'relegated' &&
          s.outcome !== 'pending' &&
          // A league nobody goes down from is no escape.
          (NATIONS[f.state.nation].tiers[s.tier - 1]?.down ?? 0) > 0,
      ),
  },

  // ---------- Squad ----------
  {
    id: 'club_legend', group: 'Squad', name: 'Club legend', how: 'Have a player reach 300 appearances for the club.',
    career: (f) => clubTotals(f).some((t) => t.apps >= 300),
  },
  { id: 'century', group: 'Squad', name: 'Century', how: 'Have a player score 100 goals for the club.', career: (f) => clubTotals(f).some((t) => t.goals >= 100) },
  { id: 'class_act', group: 'Squad', name: 'Class act', how: 'Start five players from your academy in a cup final.', moment: true },
  {
    id: 'standing_by_him', group: 'Squad', name: 'Standing by him', how: 'Keep the same manager for five full seasons.',
    career: (f) => !!f.kept.manager && f.state.season * 100 + f.state.week - f.kept.manager.since >= 500,
  },

  // ---------- Money ----------
  {
    id: 'first_million', group: 'Money', name: 'First million', how: 'Have 1 million in the bank.',
    career: (f) => f.club.finances.balance >= MILLION || (f.state.record?.peakBalance?.amount ?? 0) >= MILLION,
  },
  {
    id: 'selling_club', group: 'Money', name: 'Selling club', how: 'Sell a player for 10 million or more.',
    career: (f) => f.state.transferLog.some((t) => t.direction === 'out' && t.fee >= 10 * MILLION),
  },
  { id: 'five_in_the_black', group: 'Money', name: 'Five in the black', how: 'Make a profit five seasons in a row.', career: (f) => inARow(f.money, 5, profit) },
  {
    id: 'debt_free', group: 'Money', name: 'Debt free', how: 'Win the top-tier title without ever taking a bank loan.',
    career: (f) => !f.kept.tookLoan && f.seasons.some(champions),
  },
  {
    id: 'full_house', group: 'Money', name: 'Full house', how: 'Draw a home crowd of 50,000 or more.',
    career: (f) => (f.state.record?.recordCrowd?.attendance ?? 0) >= 50_000,
  },

  // ---------- Boardroom ----------
  {
    id: 'not_today', group: 'Boardroom', name: 'Not today', how: 'Refuse the board\'s request to resign, then win promotion.',
    career: (f) => f.kept.refusedResign !== undefined && f.seasons.some((s) => promoted(s) && s.season >= f.kept.refusedResign!),
  },
];

/** Two for every nation: its top-tier title on any difficulty, and on Normal or Hard. A new nation brings its own pair. */
function nationTitles(): Achievement[] {
  return NATION_IDS.flatMap((n): Achievement[] => {
    const { name } = NATIONS[n];
    const league = NATIONS[n].tiers[0].name;
    return [
      {
        id: `title_${n}`, group: 'Nation titles', nation: n, level: 'Easy', name: `Champions of ${name}`,
        how: `Win the ${league} in ${name} on any difficulty.`, profile: (p) => p.titles.includes(n),
      },
      {
        id: `title_${n}_normal`, group: 'Nation titles', nation: n, level: 'Normal', name: `Champions of ${name} on Normal`,
        how: `Win the ${league} in ${name} on Normal or Hard.`, profile: (p) => p.normalTitles.includes(n),
      },
    ];
  });
}

export const ACHIEVEMENTS: Achievement[] = [...GENERAL, ...nationTitles()];

const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export function achievement(id: string): Achievement | undefined {
  return BY_ID.get(id);
}

/** What this career keeps about achievements, created on first use for older saves. */
export function careerAchievements(state: GameState): CareerAchievements {
  if (!state.achievements) state.achievements = { earned: {} };
  return state.achievements;
}

/** The club's finished league seasons under this chairman, with how each one ended. */
export function seasonLines(state: GameState): SeasonLine[] {
  const club = state.clubs[state.playerClubId];
  const history = club.history.filter((h) => h.season >= state.startSeason);
  const tierNow = state.groups.find((g) => g.clubIds.includes(club.id))?.tier ?? 0;
  const summary = state.lastSeasonSummary;
  return history.map((h, i) => {
    let outcome: SeasonLine['outcome'];
    const next = history[i + 1];
    if (next || h.season < state.season) {
      const nextTier = next ? next.tier : tierNow;
      outcome = nextTier < h.tier ? 'promoted' : nextTier > h.tier ? 'relegated' : 'stayed';
    } else if (summary && summary.season === h.season && !summary.playoffPending) {
      outcome = summary.outcome === 'champions' ? 'stayed' : summary.outcome;
    } else {
      outcome = 'pending';
    }
    if (h.tier === 1 && h.position === 1) outcome = 'champions';
    return { season: h.season, tier: h.tier, position: h.position, outcome };
  });
}

function careerFacts(state: GameState, kept: CareerAchievements): CareerFacts {
  const me = state.playerClubId;
  const club = state.clubs[me];
  const group = state.groups.find((g) => g.clubIds.includes(me));
  const table = group ? computeTable(group) : [];
  const index = table.findIndex((r) => r.clubId === me);
  const row = table[index];
  const games = group ? group.fixtures.filter((x) => x.home === me || x.away === me).length : 0;
  return {
    state,
    kept,
    club,
    tier: group?.tier ?? 0,
    seasons: seasonLines(state),
    squad: Object.values(state.players).filter((p) => p.clubId === me && !p.academy && !p.loan),
    // The summer after a season still counts toward it, so its money is final once the next season is under way.
    money: club.finances.history.filter((h) => h.season >= state.startSeason && h.season < state.season),
    league: { position: index + 1, size: table.length, played: row?.played ?? 0, lost: row?.lost ?? 0, games },
  };
}

/** Things a later check needs that the game does not otherwise remember. */
function remember(f: CareerFacts): void {
  const { state, kept, club } = f;
  if (state.loans.length > 0) kept.tookLoan = true;
  const now = state.season * 100 + state.week;
  if (!kept.manager || kept.manager.id !== club.managerId) kept.manager = { id: club.managerId, since: now };
  // Halfway through the league: is the club bottom?
  const half = Math.floor(f.league.games / 2);
  if (state.phase === 'season' && half > 0 && f.league.played === half) {
    if (f.league.position === f.league.size) kept.bottomAtHalfway = state.season;
    else if (kept.bottomAtHalfway === state.season) kept.bottomAtHalfway = undefined;
  }
}

function earn(state: GameState, kept: CareerAchievements, id: string): void {
  kept.earned[id] = { season: state.season, week: state.week };
}

/**
 * Looks at the career as it stands and marks every achievement it has now
 * earned. Safe to call as often as you like. Returns the ids earned by this call.
 */
export function checkAchievements(state: GameState): string[] {
  const kept = careerAchievements(state);
  const facts = careerFacts(state, kept);
  remember(facts);
  const fresh: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!a.career || kept.earned[a.id]) continue;
    if (a.career(facts)) {
      earn(state, kept, a.id);
      fresh.push(a.id);
    }
  }
  return fresh;
}

/** After every match of the chairman's club: the achievements that depend on who was on the pitch. */
export function noteMatch(state: GameState, m: MatchResult, competition?: string): void {
  const kept = careerAchievements(state);
  const classAct = BY_ID.get('class_act')!;
  if (kept.earned[classAct.id] || !competition) return;
  const finals = [state.cup?.name, state.continental?.name].filter(Boolean).map((n) => `${n} Final`);
  if (!finals.includes(competition)) return;
  const lineup = m.home === state.playerClubId ? m.homeLineup : m.awayLineup;
  const ours = lineup.filter((e) => state.players[e.playerId]?.homegrown).length;
  if (ours >= 5) earn(state, kept, classAct.id);
}

/** The chairman refused the board's request to step down. */
export function noteResignRefused(state: GameState): void {
  careerAchievements(state).refusedResign = state.season;
}
