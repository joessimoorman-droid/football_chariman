import type { Difficulty } from './types';

// Every number worth tuning lives here, so balancing never means hunting
// through the engine.

export const MATCH = {
  /**
   * Share of each factor in a team's match strength: rating 55%, chemistry 20%,
   * manager 10%, morale and home advantage 15%. Each factor is on a 0-100 scale
   * before weighting. Rating outweighs the manager so a clearly better squad is
   * a clear favourite even under a weak manager.
   */
  weights: {
    rating: 0.55,
    chemistry: 0.2,
    manager: 0.1,
    moraleHome: 0.15,
  },
  /** Points added to the morale/home factor for the home side. */
  homeBonus: 15,
  /** Average goals per team when both sides are equal. */
  baseGoals: 1.3,
  /** How strongly a strength gap changes expected goals (per strength point). */
  gapSensitivity: 0.1,
  /** Day-to-day luck: standard deviation of a random swing in strength points. */
  luck: 2.5,
  /** Expected goals are clamped to this range. */
  minGoals: 0.15,
  maxGoals: 4.5,
  disallowedShare: 0.07,
  yellowsPerTeam: 1.6,
  /** A booked player plays more carefully: their chance of another card is scaled by this. */
  bookedCaution: 0.25,
  /** Straight reds per team per match (second yellows come on top). */
  redChance: 0.022,
  /** Per player short: own scoring is multiplied by the first, the opponent's by the second. */
  shortHandedAttack: 0.65,
  shortHandedDefence: 1.3,
  /** The opponent's scoring is multiplied by this while an outfield player is in goal. */
  makeshiftKeeper: 1.7,
  injuryChance: 0.12,
};

export const SQUAD = {
  size: 22,
  minSize: 18,
  maxSize: 30,
  /** Fitness lost by playing 90 minutes, and recovered every week. */
  fitnessCost: 22,
  fitnessRecovery: 18,
  /** Below this fitness the manager rests a player if there is cover. */
  restBelow: 70,
  yellowBanEvery: 5,
};

/** Average player rating of a club by tier, before the nation's adjustment. */
export const TIER_QUALITY = [0, 74, 65, 57, 49, 42];
export const TIER_SPREAD = 5;

/**
 * What a nation's stars change, by stars from 1 to 5 (nationStars in nations.ts).
 * Two stars play as the game did before nations had stars.
 * - startGap: rating points on your first squad and manager, against the fifth
 *   tier's average. A hard nation starts you behind the league.
 * - spread: how far the clubs of a tier lie apart when the world is made, as a
 *   multiplier. A hard nation has stronger clubs at the top of every tier.
 * Wages need no setting of their own: they follow a player's rating, so a
 * strong nation's wage bill is higher at every tier.
 */
export const NATION_DIFFICULTY = {
  startGap: [0, 1, 0, -1, -2, -3],
  spread: [0, 0.85, 1, 1.1, 1.2, 1.3],
};

export const FINANCE = {
  /** TV money per week by tier. */
  tvPerWeek: [0, 520_000, 70_000, 14_000, 4_000, 1_200],
  /** Base sponsor income per week by tier (setup slider and fans scale it). */
  sponsorPerWeek: [0, 300_000, 45_000, 9_000, 2_600, 900],
  /** Default matchday ticket price by tier. */
  ticketPrice: [0, 48, 30, 22, 15, 10],
  /** Season ticket price per match, as a share of the default ticket price, scaled by reputation. */
  seasonTicketShare: 0.75,
  /** Share of the fanbase that buys a season ticket. */
  seasonTicketUptake: 0.22,
  foodPerFan: 4,
  merchPerFanPerWeek: 0.25,
  /** Non-player staff wage bill per week by tier. */
  staffPerWeek: [0, 140_000, 22_000, 5_500, 1_800, 600],
  /** Weekly interest on a negative balance. */
  overdraftWeeklyRate: 0.004,
  /** Prize money for finishing first, by tier; lower places get a sliding share. */
  prizeTop: [0, 30_000_000, 3_000_000, 500_000, 120_000, 25_000],
  /** Bonus for promotion, by the tier promoted from. */
  promotionBonus: [0, 0, 8_000_000, 1_200_000, 250_000, 60_000],
};

/** How results grow or shrink a fanbase (see fanbaseChange in engine.ts). */
export const FANS = {
  /** Share of the fanbase won by a win, or lost by a defeat, against a club with as many fans. */
  perResult: 0.006,
  /** How strongly the opponent's size changes that: (their fans / ours) to this power. */
  sizePower: 1,
  /** The size ratio counts only within this range, so one match never swings too far. */
  minRatio: 0.2,
  maxRatio: 5,
  /** A draw moves the fanbase by this share of the difference between a win and a defeat. */
  drawShare: 0.3,
  minFanbase: 200,
};

/** How a player's wage demand on a new contract builds on what he earns now (see wageDemand in transfers.ts). */
export const RENEWAL = {
  /** Share of the gap between his current wage and his market wage he asks to close. */
  gapShare: 0.4,
  /** Never more than this multiple of his current wage... */
  maxRaise: 3,
  /** ...unless he is better than your best-paid player: then he wants this much more than him (never above his market wage). */
  overTopEarner: 1.2,
};

/** Weekly wage for a player of a given rating. */
export function wageFor(rating: number): number {
  const raw = 40 * Math.pow(1.13, rating - 30);
  return roundNice(raw);
}

export function managerWageFor(quality: number): number {
  return roundNice(wageFor(quality) * 1.3);
}

export function roundNice(n: number): number {
  if (n < 1000) return Math.round(n / 10) * 10;
  if (n < 10_000) return Math.round(n / 50) * 50;
  if (n < 100_000) return Math.round(n / 500) * 500;
  return Math.round(n / 5000) * 5000;
}

export const SETUP = {
  /**
   * Points to spread over the sliders, by difficulty. The training ground and
   * academy start at the difficulty's facility level and a point buys one
   * level more, up to the difficulty's facility cap.
   */
  budget: { Easy: 34, Normal: 25, Hard: 17 },
  sliderMax: 10,
};

/** The setup sliders that are facility levels rather than 0-10 strengths. */
export const FACILITY_SLIDERS = ['training', 'academy'] as const;

/**
 * Everything difficulty changes after setup.
 * - facilityStart / facilityMax: training ground and academy level at the start,
 *   and the highest level setup points can buy.
 * - wage: multiplier on what players at your club earn and ask for.
 * - ambition: how keen players are on a bigger move (sulking after a blocked
 *   move, the chance they push for one).
 * - loyalty: how much players stick with the club (transfer requests, how much
 *   a loyal player gives up on a new contract).
 */
export const DIFFICULTY: Record<Difficulty, { facilityStart: number; facilityMax: number; wage: number; ambition: number; loyalty: number }> = {
  Easy: { facilityStart: 2, facilityMax: 6, wage: 0.8, ambition: 0.6, loyalty: 1.4 },
  Normal: { facilityStart: 2, facilityMax: 4, wage: 1, ambition: 1, loyalty: 1 },
  Hard: { facilityStart: 1, facilityMax: 1, wage: 1.2, ambition: 1.4, loyalty: 0.6 },
};

/** Difficulty settings of a game (older saves without one play as Normal). */
export function difficultyOf(state: { difficulty?: Difficulty }): (typeof DIFFICULTY)[Difficulty] {
  return DIFFICULTY[state.difficulty ?? 'Normal'] ?? DIFFICULTY.Normal;
}

/** What a player of this rating earns at your club, with the difficulty's wage level. */
export function clubWageFor(state: { difficulty?: Difficulty }, rating: number): number {
  return wageFor(rating) * difficultyOf(state).wage;
}

export const CUPS = {
  /** Domestic cup prize for winning a tie, by rounds still to come after it (0 = winning the final). Scaled by the nation's money. */
  domesticWinPrize: [3_000_000, 1_000_000, 500_000, 250_000, 120_000, 60_000, 30_000, 15_000, 10_000, 8_000, 6_000, 5_000, 4_000],
  /** Cup crowds are a little bigger than league crowds. */
  crowdBoost: 1.2,
  /** Fitness players get back between a midweek cup match and the weekend. */
  midweekRecovery: 8,
  /**
   * Continental Champions Cup places by nation rank (NationRule.rank): how many
   * top-tier places go straight into the groups, and how many after those play
   * the qualifying round. Each row covers ranks up to `rank`.
   */
  continentalPlaces: [
    { rank: 3, direct: 3, qualifying: 1 },
    { rank: 4, direct: 2, qualifying: 2 },
    { rank: 6, direct: 2, qualifying: 1 },
    { rank: Infinity, direct: 1, qualifying: 1 },
  ],
  /** Clubs in the Continental Champions Cup group stage (groups of four). */
  continentalGroupClubs: 32,
  /** Continental Champions Cup prize money (the same in every nation). */
  continental: {
    /** For playing the qualifying round. */
    qualifying: 2_000_000,
    /** For reaching the group stage. */
    entry: 12_000_000,
    groupWin: 2_000_000,
    groupDraw: 700_000,
    /** For reaching the last 16, the quarter-finals, the semi-finals and the final. */
    reach: [6_000_000, 8_000_000, 10_000_000, 12_000_000],
    champion: 5_000_000,
  },
};
