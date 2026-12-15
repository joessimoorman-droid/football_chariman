import { aiYouthPlayer } from './academy';
import { signFreeAgentFor } from './aiTransfers';
import { DRESSING_ROOM } from './dressingRoom';
import { clubWageFor, difficultyOf, RENEWAL, roundNice, SQUAD, TIER_QUALITY, wageFor } from './config';
import { addMoney, formatMoney } from './finance';
import { PRESEASON_WEEKS } from './league';
import { stillInContinental } from './offseason';
import { leagueWeeks, NATIONS } from './nations';
import { fullName, setExpectations } from './players';
import { FORMATIONS, lineOf } from './positions';
import type { Rng } from './rng';
import { clubLabel, regionName, ROW } from './scouting';
import type { GameState, IncomingBid, Player, Position } from './types';

// ---------- windows and limits ----------

export const SUMMER_WINDOW_WEEKS = 6;
export const WINTER_WINDOW_WEEKS = 4;
export const EMBARGO_AFTER_WEEKS = 8;
/** Deadline day lasts twelve hours, each one a turn. */
export const DEADLINE_HOURS = 12;
/** By the last hour of deadline day, clubs knock this share off the price of their listed players. */
export const DEADLINE_DISCOUNT = 0.12;

/** How much a listed player's price has dropped by this hour of deadline day. */
export function deadlineDiscount(state: GameState): number {
  const d = state.deadline;
  if (!d || !d.active || d.key !== state.season * 100 + state.week) return 0;
  return (DEADLINE_DISCOUNT * Math.min(d.hour, DEADLINE_HOURS)) / DEADLINE_HOURS;
}

export function winterStart(state: GameState): number {
  return PRESEASON_WEEKS + Math.floor(leagueWeeks(state.nation) / 2);
}

/** Squads are frozen while the club plays in the Continental Champions Cup after the season. */
function inContinental(state: GameState): boolean {
  const cc = state.continental;
  return !!cc && state.phase === 'seasonEnd' && cc.season === state.season && stillInContinental(cc, state.playerClubId);
}

export function windowOpen(state: GameState): boolean {
  if (inContinental(state)) return false;
  if (state.phase === 'seasonEnd') return true;
  if (state.week < SUMMER_WINDOW_WEEKS) return true;
  const w = winterStart(state);
  return state.week >= w && state.week < w + WINTER_WINDOW_WEEKS;
}

export function windowText(state: GameState): string {
  if (inContinental(state)) return 'Window closed: squads are frozen for the Continental Champions Cup. It opens once your run ends.';
  if (state.phase === 'seasonEnd') return 'Summer window is open';
  if (state.week < SUMMER_WINDOW_WEEKS) return `Summer window closes after week ${SUMMER_WINDOW_WEEKS}`;
  const w = winterStart(state);
  if (state.week < w) return `Window closed. Winter window opens in week ${w + 1}`;
  if (state.week < w + WINTER_WINDOW_WEEKS) return `Winter window closes after week ${w + WINTER_WINDOW_WEEKS}`;
  return 'Window closed until the summer';
}

/**
 * The season a transfer counts for. The summer window after the season
 * belongs to the season that follows, so a summer signing can't be sold on
 * in the first weeks of the new season either.
 */
export function transferSeason(state: GameState): number {
  return state.phase === 'seasonEnd' ? state.season + 1 : state.season;
}

/** Players who already changed clubs this transfer season stay where they are until the next one. */
export function movedThisSeason(state: GameState, p: Player): boolean {
  return p.movedSeason === transferSeason(state);
}

export function movedText(state: GameState, p: Player): string {
  return `${p.lastName} only joined ${p.clubId > 0 ? state.clubs[p.clubId]?.name ?? 'his club' : 'his club'} this season. He can't move again until next season.`;
}

export function underEmbargo(state: GameState): boolean {
  return state.overdraftWeeks >= EMBARGO_AFTER_WEEKS;
}

function playerTier(state: GameState): number {
  return state.groups.find((g) => g.clubIds.includes(state.playerClubId))!.tier;
}

/** Typical rating at the player club's current level. */
export function levelQuality(state: GameState): number {
  return TIER_QUALITY[playerTier(state)] + NATIONS[state.nation].strength;
}

function tierOfPlayer(state: GameState, p: Player): number {
  if (p.clubId > 0) return state.groups.find((g) => g.clubIds.includes(p.clubId))?.tier ?? 5;
  return p.abroadTier ?? 5;
}

// ---------- prices ----------

export function playerValue(p: Player): number {
  const age = p.age <= 21 ? 1.5 : p.age <= 24 ? 1.3 : p.age <= 28 ? 1 : p.age <= 30 ? 0.75 : p.age <= 32 ? 0.5 : 0.3;
  const growth = p.age <= 24 ? 1 + Math.max(0, p.potential - p.rating) / 40 : 1;
  const contract = p.contractYears <= 1 ? 0.6 : p.contractYears === 2 ? 0.85 : 1;
  // Clubs know a player who has asked to leave can be had for less.
  const request = p.transferRequest ? DRESSING_ROOM.requestValueFactor : 1;
  return roundNice(wageFor(p.rating) * 52 * 1.6 * age * growth * contract * request);
}

/** What the selling club wants. Free agents cost nothing; a release clause caps the price. */
/** Share of a player's value a club asks for once he's transfer listed (unlisted players go for 120%, key players more). */
export const LISTED_PRICE = 0.75;

export function askingPrice(state: GameState, p: Player): number {
  if (p.clubId === 0 && !p.abroadClub) return 0;
  // Listed players are surplus to requirements: their club takes less.
  if (p.listed) {
    // On deadline day, clubs drop the price hour by hour to get the deal done.
    const listedAsk = roundNice(playerValue(p) * LISTED_PRICE * (1 - deadlineDiscount(state)));
    return p.releaseClause && p.releaseClause < listedAsk ? p.releaseClause : listedAsk;
  }
  let ask = playerValue(p) * 1.2;
  if (p.clubId > 0) {
    // Clubs hold on to their key players.
    const squad = Object.values(state.players).filter((x) => x.clubId === p.clubId).sort((a, b) => b.rating - a.rating);
    if (squad.indexOf(p) < 5) ask *= 1.3;
  }
  ask = roundNice(ask);
  if (p.releaseClause && p.releaseClause < ask) return p.releaseClause;
  return ask;
}

export function wageDemand(state: GameState, p: Player, renewal = false): number {
  let w = clubWageFor(state, p.rating) * 1.1;
  if (p.personality === 'Mercenary') w *= 1.3;
  // Loyal players give a little back to stay; how much depends on the difficulty's loyalty.
  if (p.personality === 'Loyal' && renewal) w *= Math.max(0.75, 1 - 0.1 * difficultyOf(state).loyalty);
  if (!renewal) {
    const drop = Math.max(0, playerTier(state) - tierOfPlayer(state, p));
    w *= 1 + drop * 0.15;
    w = Math.max(w, p.wage * 1.05);
  } else {
    w = Math.max(renewalDemand(state, p, w), p.wage);
  }
  return roundNice(w);
}

/**
 * A new contract builds on the current one: a player asks to close part of
 * the gap to his market wage, at most a few times what he earns now. A player
 * better than your best-paid player wants a little more than that player.
 */
function renewalDemand(state: GameState, p: Player, market: number): number {
  if (market <= p.wage) return market;
  let w = Math.min(p.wage + (market - p.wage) * RENEWAL.gapShare, p.wage * RENEWAL.maxRaise);
  const topEarner = Object.values(state.players)
    .filter((x) => x.id !== p.id && x.clubId === p.clubId && !x.academy && x.rating <= p.rating)
    .reduce((top, x) => Math.max(top, x.wage), 0);
  w = Math.max(w, Math.min(market, topEarner * RENEWAL.overTopEarner));
  return w;
}

export function preferredYears(p: Player): number {
  return p.age <= 23 ? 5 : p.age <= 27 ? 4 : p.age <= 30 ? 3 : p.age <= 32 ? 2 : 1;
}

/** Players far above the club's level won't talk. */
export function refusesToTalk(state: GameState, p: Player): string | null {
  if (movedThisSeason(state, p)) return movedText(state, p);
  return outOfReach(state, p);
}

/** Too good for the chairman's club at the moment. */
export function outOfReach(state: GameState, p: Player): string | null {
  const club = state.clubs[state.playerClubId];
  const limit = levelQuality(state) + 12 + club.reputation / 8;
  if (p.rating > limit) return `${p.lastName} isn't interested in joining a club of your stature yet.`;
  return null;
}

// ---------- negotiations ----------

export interface FeeTalk {
  playerId: number;
  asking: number;
  round: number;
  counter?: number;
  status: 'open' | 'agreed' | 'collapsed';
  agreedFee?: number;
  sellOnPct: number;
  message: string;
}

export function startFeeTalk(state: GameState, p: Player): FeeTalk {
  const asking = askingPrice(state, p);
  return { playerId: p.id, asking, round: 0, status: asking === 0 ? 'agreed' : 'open', agreedFee: asking === 0 ? 0 : undefined, sellOnPct: 0, message: '' };
}

/** The selling club answers an offer. Three rounds, then they stop talking. */
export function offerFee(state: GameState, talk: FeeTalk, offer: number, sellOnPct: number): FeeTalk {
  const p = state.players[talk.playerId];
  const seller = clubLabel(state, p);
  const target = talk.asking * (1 - (sellOnPct / 100) * 0.5);
  const round = talk.round + 1;
  if (p.releaseClause && offer >= p.releaseClause) {
    return { ...talk, round, status: 'agreed', agreedFee: offer, sellOnPct, message: `${seller} have to accept: the offer meets the release clause.` };
  }
  if (offer >= target * 0.97) {
    return { ...talk, round, status: 'agreed', agreedFee: offer, sellOnPct, message: `${seller} accept your offer.` };
  }
  if (round >= 3) {
    return { ...talk, round, status: 'collapsed', sellOnPct, message: `${seller} end the talks. Try again in a later window.` };
  }
  if (offer < target * 0.55) {
    return { ...talk, round, counter: roundNice(target), sellOnPct, message: `${seller} call that offer insulting. They want ${'⁠'}their full price.` };
  }
  const counter = roundNice(Math.max(offer, target - (target - offer) * 0.3 * round));
  return { ...talk, round, counter, sellOnPct, message: `${seller} say no, but would take a little less than they asked.` };
}

export interface ContractOffer {
  wage: number;
  signingFee: number;
  years: number;
  releaseClause?: number;
}

export interface ContractTalk {
  playerId: number;
  renewal: boolean;
  demandWage: number;
  demandSigning: number;
  years: number;
  round: number;
  status: 'open' | 'agreed' | 'walked';
  message: string;
}

export function startContractTalk(state: GameState, p: Player, renewal = false): ContractTalk {
  const demandWage = wageDemand(state, p, renewal);
  return {
    playerId: p.id,
    renewal,
    demandWage,
    demandSigning: renewal ? roundNice(demandWage * 4) : roundNice(demandWage * 10),
    years: preferredYears(p),
    round: 0,
    status: 'open',
    message: '',
  };
}

function contractScore(talk: ContractTalk, o: ContractOffer): number {
  const years = Math.max(1, o.years);
  const asked = talk.demandWage * 52 * years + talk.demandSigning;
  const offered = o.wage * 52 * years + o.signingFee;
  let score = offered / asked;
  score -= Math.abs(o.years - talk.years) * 0.04;
  if (o.releaseClause) score += 0.04;
  return score;
}

/** The agent answers: accept, counter or walk away. Three rounds at most. */
export function offerContract(state: GameState, talk: ContractTalk, o: ContractOffer): ContractTalk {
  const p = state.players[talk.playerId];
  const round = talk.round + 1;
  const score = contractScore(talk, o);
  if (score >= 1) return { ...talk, round, status: 'agreed', message: `${p.lastName}'s agent accepts. Deal agreed!` };
  if (round >= 3 || score < 0.7) {
    return { ...talk, round, status: 'walked', message: score < 0.7 ? `${p.lastName}'s agent walks out: that offer is nowhere near.` : `${p.lastName}'s agent has had enough and walks away.` };
  }
  const demandWage = roundNice(talk.demandWage - (talk.demandWage - o.wage) * 0.35);
  const demandSigning = roundNice(talk.demandSigning - Math.max(0, talk.demandSigning - o.signingFee) * 0.35);
  return { ...talk, round, demandWage: Math.max(o.wage, demandWage), demandSigning, message: `${p.lastName}'s agent wants a bit more. Final rounds are coming.` };
}

// ---------- completing deals ----------

export function canBuy(state: GameState, totalCost: number): string | null {
  if (!windowOpen(state)) return 'The transfer window is closed.';
  if (underEmbargo(state)) return 'The club is under a transfer embargo until the bank balance is back above zero.';
  const squad = Object.values(state.players).filter((p) => p.clubId === state.playerClubId && !p.academy && !p.loan).length;
  if (squad >= SQUAD.maxSize) return `Your squad is full (${SQUAD.maxSize} players). Sell or release someone first.`;
  if (state.clubs[state.playerClubId].finances.balance < totalCost) return "You can't afford this deal.";
  return null;
}

function news(state: GameState, title: string, body: string, tone: 'good' | 'bad' | 'neutral' = 'neutral'): void {
  state.news.unshift({ id: state.nextId++, week: state.week, season: state.season, title, body, tone });
  state.news = state.news.slice(0, 60);
}

/** Make sure an AI club never drops below a playable squad after selling. */
export function refillClub(state: GameState, rng: Rng, clubId: number, position: Position): void {
  const squad = Object.values(state.players).filter((p) => p.clubId === clubId && !p.academy);
  if (squad.length >= 18) return;
  // A free agent if there is one at a fitting level, otherwise a youngster from the club's academy.
  const tier = state.groups.find((g) => g.clubIds.includes(clubId))?.tier ?? 5;
  const p = signFreeAgentFor(state, rng, clubId, position, TIER_QUALITY[tier] + NATIONS[state.nation].strength, transferSeason(state), state.phase === 'seasonEnd' ? 0 : state.week) ?? aiYouthPlayer(state, rng, clubId, position);
  setExpectations([...squad, p]);
}

export function signPlayer(state: GameState, rng: Rng, playerId: number, fee: number, sellOnPct: number, c: ContractOffer): string | null {
  const p = state.players[playerId];
  if (movedThisSeason(state, p)) return movedText(state, p);
  const err = canBuy(state, fee + c.signingFee);
  if (err) return err;
  const club = state.clubs[state.playerClubId];
  const from = clubLabel(state, p);
  const fromClubId = p.clubId;
  if (fee > 0) addMoney(club, 'Transfer fees', -fee);
  if (c.signingFee > 0) addMoney(club, 'Signing fees', -c.signingFee);
  p.clubId = club.id;
  p.movedSeason = transferSeason(state);
  p.listed = false;
  p.freeSince = undefined;
  p.abroadClub = undefined;
  p.abroadTier = undefined;
  p.wage = c.wage;
  p.contractYears = c.years;
  p.releaseClause = c.releaseClause;
  p.sellOnPct = sellOnPct || undefined;
  p.morale = 75;
  p.recentStarts = 0;
  delete state.scouting.known[p.id];
  state.scouting.shortlist = state.scouting.shortlist.filter((id) => id !== p.id);
  setExpectations(Object.values(state.players).filter((x) => x.clubId === club.id && !x.academy));
  if (fromClubId > 0) refillClub(state, rng, fromClubId, p.positions[0]);
  state.transferLog.unshift({ season: state.season, week: state.week, playerName: fullName(p), fromName: from, toName: club.name, fee, direction: 'in' });
  news(state, `${fullName(p)} signs!`, `${p.positions[0]}, ${p.age}, joins from ${from}${fee ? ` for ${fee.toLocaleString()}` : ' on a free'}. ${c.years}-year contract.`, 'good');
  return null;
}

export function renewContract(state: GameState, playerId: number, c: ContractOffer): string | null {
  const p = state.players[playerId];
  const club = state.clubs[state.playerClubId];
  if (club.finances.balance < c.signingFee) return "You can't afford the signing fee.";
  if (c.signingFee > 0) addMoney(club, 'Signing fees', -c.signingFee);
  p.wage = c.wage;
  p.contractYears = c.years;
  p.releaseClause = c.releaseClause;
  p.morale = Math.min(100, p.morale + 8);
  news(state, `${fullName(p)} signs a new contract`, `${c.years} more years at the club.`, 'good');
  return null;
}

/** Pay half of the wages left on the contract and let the player go. */
export function releaseCost(p: Player): number {
  return Math.round(p.wage * 52 * Math.max(1, p.contractYears) * 0.5);
}

export function releasePlayer(state: GameState, playerId: number): void {
  const p = state.players[playerId];
  const club = state.clubs[state.playerClubId];
  addMoney(club, 'Transfer fees', -releaseCost(p));
  p.clubId = 0;
  p.loan = undefined;
  p.contractYears = 0;
  p.freeSince = state.season;
  p.sellOnPct = undefined;
  p.releaseClause = undefined;
  p.listed = false;
  state.incomingBids = state.incomingBids.filter((b) => b.playerId !== p.id);
  news(state, `${fullName(p)} released`, 'The player leaves as a free agent.', 'neutral');
}

export function sellPlayer(state: GameState, p: Player, buyerId: number, buyerName: string, fee: number): void {
  const club = state.clubs[state.playerClubId];
  addMoney(club, 'Player sales', fee);
  if (p.sellOnPct) addMoney(club, 'Transfer fees', -Math.round(fee * (p.sellOnPct / 100)));
  const squad = Object.values(state.players).filter((x) => x.clubId === club.id && !x.academy).sort((a, b) => b.rating - a.rating);
  const favourite = squad.indexOf(p) < 3 || p.traits.includes('Fan favourite');
  if (favourite) club.fanMood = Math.max(5, club.fanMood - 6);
  p.clubId = buyerId;
  p.movedSeason = transferSeason(state);
  p.listed = false;
  p.loan = undefined;
  if (buyerId === 0) {
    p.abroadClub = buyerName;
    p.region = p.region === state.nation ? ROW : p.region;
  }
  p.sellOnPct = undefined;
  p.releaseClause = undefined;
  p.wage = Math.round(wageFor(p.rating));
  p.contractYears = 3;
  state.incomingBids = state.incomingBids.filter((b) => b.playerId !== p.id);
  state.transferLog.unshift({ season: state.season, week: state.week, playerName: fullName(p), fromName: club.name, toName: buyerName, fee, direction: 'out' });
  news(state, `${fullName(p)} sold to ${buyerName}`, `Fee: ${fee.toLocaleString()}.${favourite ? ' The fans are sad to see a favourite go.' : ''}`, 'neutral');
}

export function acceptBid(state: GameState, bidId: number): string | null {
  const bid = state.incomingBids.find((b) => b.id === bidId);
  if (!bid) return 'That bid has gone.';
  if (!windowOpen(state)) return 'The transfer window is closed.';
  if (movedThisSeason(state, state.players[bid.playerId])) return movedText(state, state.players[bid.playerId]);
  sellPlayer(state, state.players[bid.playerId], bid.fromClub, bid.fromName, bid.fee);
  return null;
}

/** Turn a bid down. Returns the bid. `sulk: false` when a follow-up decision handles his mood instead. */
export function rejectBid(state: GameState, bidId: number, sulk = true): IncomingBid | undefined {
  const bid = state.incomingBids.find((b) => b.id === bidId);
  if (!bid) return undefined;
  const p = state.players[bid.playerId];
  // Ambitious players sulk when a bigger move is blocked.
  if (sulk && p && (p.personality === 'Mercenary' || p.personality === 'Ego')) p.morale = Math.max(5, p.morale - Math.round(10 * difficultyOf(state).ambition));
  state.incomingBids = state.incomingBids.filter((b) => b.id !== bidId);
  return bid;
}

/** League tier of a bidding club; 0 for a club abroad. */
export function buyerTier(state: GameState, clubId: number): number {
  if (clubId <= 0) return 0;
  return state.groups.find((g) => g.clubIds.includes(clubId))?.tier ?? 5;
}

/** A bid is a big move for the player when it comes from a higher tier or from abroad. */
export function isBigMove(state: GameState, bid: IncomingBid): boolean {
  return buyerTier(state, bid.fromClub) < playerTier(state);
}

/** Ask for more. Up to 15% more is accepted; beyond that the buyer walks away. */
export function counterBid(state: GameState, bidId: number, fee: number): string {
  const bid = state.incomingBids.find((b) => b.id === bidId);
  if (!bid) return 'That bid has gone.';
  if (bid.countered) {
    state.incomingBids = state.incomingBids.filter((b) => b.id !== bidId);
    return `${bid.fromName} have already improved their offer once and walk away.`;
  }
  if (fee <= bid.fee * 1.15) {
    bid.fee = fee;
    bid.countered = true;
    return `${bid.fromName} agree to pay ${fee.toLocaleString()}. Accept it to complete the sale.`;
  }
  state.incomingBids = state.incomingBids.filter((b) => b.id !== bidId);
  return `${bid.fromName} think that's too much and pull out.`;
}

// ---------- listing your own players ----------

/** Morale lost when a player learns the club wants to sell him. Mercenaries don't mind. */
export const LISTING_MORALE_HIT = 5;
/** Most open bids a listed player of yours can have at once. */
export const MAX_BIDS_LISTED = 2;

/** Put one of your players on the transfer list, or take him off. */
export function setListed(state: GameState, playerId: number, listed: boolean): string | null {
  const p = state.players[playerId];
  if (!p || p.clubId !== state.playerClubId || p.academy) return 'Only first-team players at your club can be listed.';
  if (p.loan && listed) return `${p.lastName} is out on loan. Recall him first.`;
  if (listed && movedThisSeason(state, p)) return movedText(state, p);
  if (!!p.listed === listed) return null;
  p.listed = listed;
  if (listed) {
    if (p.personality !== 'Mercenary') p.morale = Math.max(5, p.morale - LISTING_MORALE_HIT);
    news(state, `${fullName(p)} transfer listed`, `Clubs will be told he is available for around ${roundNice(playerValue(p) * LISTED_PRICE).toLocaleString()}. Expect more bids, but lower ones.`, 'neutral');
  }
  return null;
}

/** Your players currently on the transfer list. */
export function ownListed(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.listed && p.clubId === state.playerClubId);
}

function makeBid(state: GameState, rng: Rng, p: Player, fee: number, exclude: number[] = []): IncomingBid {
  let buyer = pickBuyer(state, rng, p);
  for (let i = 0; i < 3 && exclude.includes(buyer.id) && buyer.id > 0; i++) buyer = pickBuyer(state, rng, p);
  const bid: IncomingBid = { id: state.nextId++, playerId: p.id, fromClub: buyer.id, fromName: buyer.name, fee: roundNice(fee), expiresWeek: state.week + 2 };
  state.incomingBids.push(bid);
  return bid;
}

/** Other clubs bid for your players while the window is open. Listed players draw more, cheaper bids. */
export function generateBids(state: GameState, rng: Rng): void {
  state.incomingBids = state.incomingBids.filter((b) => b.expiresWeek > state.week && state.players[b.playerId]?.clubId === state.playerClubId && !state.players[b.playerId].loan);
  if (!windowOpen(state) || state.phase === 'seasonEnd') return;
  // Players who joined this season can't be sold on yet.
  const squad = Object.values(state.players).filter((p) => p.clubId === state.playerClubId && !p.academy && !p.loan && !movedThisSeason(state, p));
  const level = levelQuality(state);
  // Listed players: clubs know they're available and come in near the listed price.
  for (const p of rng.shuffle(squad.filter((x) => x.listed))) {
    const open = state.incomingBids.filter((b) => b.playerId === p.id);
    if (open.length >= MAX_BIDS_LISTED) continue;
    const appeal = (open.length ? 0.2 : 0.45) + Math.max(0, p.rating - level) * 0.01;
    if (!rng.chance(appeal)) continue;
    const bid = makeBid(state, rng, p, playerValue(p) * rng.range(0.6, 0.9), open.map((b) => b.fromClub));
    news(state, `Bid for ${fullName(p)}`, `${bid.fromName} offer ${bid.fee.toLocaleString()} for your listed player. Answer in Transfers within 2 weeks.`, 'neutral');
  }
  let made = 0;
  for (const p of rng.shuffle(squad.filter((x) => !x.listed))) {
    if (made >= 2) break;
    if (state.incomingBids.some((b) => b.playerId === p.id)) continue;
    const appeal = 0.02 + Math.max(0, p.rating - level) * 0.006 + (p.potential - p.rating > 10 ? 0.02 : 0);
    if (!rng.chance(appeal)) continue;
    const value = playerValue(p);
    // Release clause: a richer club simply pays it.
    if (p.releaseClause && p.releaseClause <= value * 1.3 && rng.chance(0.5)) {
      const buyer = pickBuyer(state, rng, p);
      sellPlayer(state, p, buyer.id, buyer.name, p.releaseClause);
      news(state, `Release clause triggered`, `${buyer.name} paid ${fullName(p)}'s release clause. There was nothing you could do.`, 'bad');
      made++;
      continue;
    }
    const bid = makeBid(state, rng, p, value * rng.range(0.8, 1.25));
    news(state, `Bid for ${fullName(p)}`, `${bid.fromName} offer ${bid.fee.toLocaleString()}. Answer in the Transfers tab within 2 weeks.`, 'neutral');
    made++;
  }
}

/**
 * One hour of transfer deadline day. Clubs that left it late come in for your
 * players, and they pay more the closer it gets to the deadline. Returns what
 * happened, for the deadline day feed.
 */
export function deadlineBids(state: GameState, rng: Rng, hour: number): string[] {
  const lines: string[] = [];
  state.incomingBids = state.incomingBids.filter((b) => state.players[b.playerId]?.clubId === state.playerClubId && !state.players[b.playerId].loan);
  if (!windowOpen(state) || state.phase === 'seasonEnd') return lines;
  // Players who joined this season can't be sold on yet.
  const squad = Object.values(state.players).filter((p) => p.clubId === state.playerClubId && !p.academy && !p.loan && !movedThisSeason(state, p));
  const level = levelQuality(state);
  // 0 in the first hour, 1 in the last: desperation grows.
  const urgency = Math.min(1, Math.max(0, (hour - 1) / 11));
  for (const p of rng.shuffle(squad.filter((x) => x.listed))) {
    const open = state.incomingBids.filter((b) => b.playerId === p.id);
    if (open.length >= MAX_BIDS_LISTED) continue;
    if (!rng.chance(0.16 + urgency * 0.12 + Math.max(0, p.rating - level) * 0.01)) continue;
    const bid = makeBid(state, rng, p, playerValue(p) * rng.range(0.6, 0.85) * (1 + urgency * 0.25), open.map((b) => b.fromClub));
    bid.expiresWeek = state.week + 1;
    lines.push(`${bid.fromName} bid ${formatMoney(state, bid.fee)} for ${fullName(p)}.`);
  }
  let made = 0;
  for (const p of rng.shuffle(squad.filter((x) => !x.listed))) {
    if (made >= 1) break;
    if (state.incomingBids.some((b) => b.playerId === p.id)) continue;
    const appeal = 0.008 + Math.max(0, p.rating - level) * 0.003 + urgency * 0.01;
    if (!rng.chance(appeal)) continue;
    const bid = makeBid(state, rng, p, playerValue(p) * rng.range(0.9, 1.3) * (1 + urgency * 0.2));
    bid.expiresWeek = state.week + 1;
    lines.push(`${bid.fromName} make a late move for ${fullName(p)}: ${formatMoney(state, bid.fee)}.`);
    made++;
  }
  return lines;
}

function pickBuyer(state: GameState, rng: Rng, p: Player): { id: number; name: string } {
  if (rng.chance(0.3)) {
    const regionsAbroad = Object.keys(NATIONS).filter((n) => n !== state.nation);
    const region = rng.pick(regionsAbroad);
    const names = Object.values(state.players).filter((x) => x.region === region && x.abroadClub).map((x) => x.abroadClub!);
    return { id: 0, name: names.length ? rng.pick(names) : `a club in ${regionName(region)}` };
  }
  const candidates = state.groups
    .filter((g) => TIER_QUALITY[g.tier] + NATIONS[state.nation].strength >= p.rating - 4)
    .flatMap((g) => g.clubIds)
    .filter((id) => id !== state.playerClubId);
  const id = candidates.length ? rng.pick(candidates) : rng.pick(state.groups[0].clubIds);
  return { id, name: state.clubs[id].name };
}

// ---------- the manager's wishlist ----------

export interface WishItem {
  position: Position;
  minRating: number;
  reason: string;
}

/** The manager asks for the positions where the team is thin or weak. */
export function managerWishlist(state: GameState): WishItem[] {
  const club = state.clubs[state.playerClubId];
  const manager = state.managers[club.managerId];
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id && !p.academy && !p.loan && p.injuryWeeks < 6);
  const slots = FORMATIONS[manager.formation];
  const xiAvg = [...squad].sort((a, b) => b.rating - a.rating).slice(0, 11).reduce((s, p) => s + p.rating, 0) / 11;
  const wishes: WishItem[] = [];
  const seen = new Set<Position>();
  for (const slot of slots) {
    if (seen.has(slot)) continue;
    seen.add(slot);
    const need = slots.filter((s) => s === slot).length;
    const options = squad.filter((p) => p.positions.includes(slot)).sort((a, b) => b.rating - a.rating);
    if (options.length < need + 1) {
      wishes.push({ position: slot, minRating: Math.round(xiAvg - 3), reason: `Only ${options.length} natural ${slot}${options.length === 1 ? '' : 's'} for ${need} place${need > 1 ? 's' : ''}` });
    } else if (options[need - 1].rating < xiAvg - 4) {
      wishes.push({ position: slot, minRating: Math.round(xiAvg), reason: `Our best ${slot} options are below the rest of the team` });
    }
  }
  // Prefer gaps in the spine, then by line.
  const order = { GK: 0, DEF: 1, MID: 2, ATT: 3 };
  return wishes.sort((a, b) => order[lineOf(a.position)] - order[lineOf(b.position)]).slice(0, 3);
}

// ---------- the transfer list ----------

/** Players on the public transfer list: listed by their clubs, at home and abroad. */
export function transferListed(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.listed && p.clubId !== state.playerClubId);
}

/** Free agents anywhere: no club, no fee. */
export function freeAgents(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === 0 && !p.abroadClub);
}

/**
 * Clubs put surplus players on the list and take some off again. Called at the
 * start of each season and once a month. Each AI club keeps one to three
 * players listed: the weakest, the oldest, or ones it has too many of.
 */
export function refreshTransferList(state: GameState, rng: Rng, seasonStart = false): void {
  const byClub = new Map<number, Player[]>();
  const abroad: Player[] = [];
  for (const p of Object.values(state.players)) {
    // Your own players stay listed until you take them off or sell them.
    if (p.clubId === state.playerClubId) continue;
    if (p.clubId > 0) {
      const list = byClub.get(p.clubId) ?? [];
      list.push(p);
      byClub.set(p.clubId, list);
    } else if (p.abroadClub) abroad.push(p);
    else p.listed = false;
  }
  for (const [, squad] of byClub) {
    // Some come off the list: the club changed its mind.
    for (const p of squad) if (p.listed && rng.chance(seasonStart ? 0.5 : 0.1)) p.listed = false;
    const listed = squad.filter((p) => p.listed).length;
    const want = (squad.length > SQUAD.size ? 2 : 1) + (rng.chance(0.3) ? 1 : 0);
    if (listed >= want) continue;
    if (!seasonStart && !rng.chance(0.3)) continue;
    const sorted = [...squad].filter((p) => !p.listed).sort((a, b) => surplusScore(b) - surplusScore(a));
    for (let i = 0; i < want - listed && i < sorted.length; i++) {
      const pick = rng.weighted(sorted.slice(0, 5), [5, 3, 2, 1, 1].slice(0, Math.min(5, sorted.length)));
      pick.listed = true;
      sorted.splice(sorted.indexOf(pick), 1);
    }
  }
  // Abroad, about one player in eight is for sale at any time.
  for (const p of abroad) {
    if (p.listed && rng.chance(0.12)) p.listed = false;
    else if (!p.listed && rng.chance(seasonStart ? 0.12 : 0.02)) p.listed = true;
  }
}

/** How likely a club is to want rid of a player. */
function surplusScore(p: Player): number {
  return -p.rating + Math.max(0, p.age - 29) * 3 + (p.morale < 40 ? 6 : 0) + (p.personality === 'Mercenary' ? 3 : 0);
}

export interface WindowStatus {
  open: boolean;
  /** Short headline, e.g. "Transfer window open". */
  title: string;
  /** When it closes or opens next. */
  detail: string;
  /** Week ranges (0-based, end exclusive) the windows cover this season. */
  ranges: [number, number][];
}

export function windowStatus(state: GameState): WindowStatus {
  const w = winterStart(state);
  const ranges: [number, number][] = [
    [0, SUMMER_WINDOW_WEEKS],
    [w, w + WINTER_WINDOW_WEEKS],
  ];
  const weeks = (n: number) => `${n} week${n === 1 ? '' : 's'}`;
  if (inContinental(state)) return { open: false, title: 'Transfer window closed', detail: 'Squads are frozen for the Continental Champions Cup. The summer window opens once your run ends.', ranges };
  if (state.phase === 'seasonEnd') return { open: true, title: 'Transfer window open', detail: 'The summer window is open until week 6 of next season.', ranges };
  if (state.week < SUMMER_WINDOW_WEEKS) {
    const left = SUMMER_WINDOW_WEEKS - state.week;
    return { open: true, title: 'Transfer window open', detail: `Summer window closes in ${weeks(left)} (after week ${SUMMER_WINDOW_WEEKS}).`, ranges };
  }
  if (state.week < w) return { open: false, title: 'Transfer window closed', detail: `Winter window opens in ${weeks(w - state.week)} (week ${w + 1}).`, ranges };
  if (state.week < w + WINTER_WINDOW_WEEKS) {
    const left = w + WINTER_WINDOW_WEEKS - state.week;
    return { open: true, title: 'Transfer window open', detail: `Winter window closes in ${weeks(left)} (after week ${w + WINTER_WINDOW_WEEKS}).`, ranges };
  }
  return { open: false, title: 'Transfer window closed', detail: 'Shut until the summer. It reopens when the season ends.', ranges };
}
