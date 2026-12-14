import type { GameState } from '../game/types';

/** Short first-visit tips, one per tab. */
export const TIPS: Record<string, { title: string; body: string }> = {
  home: {
    title: 'Your week starts here',
    body: 'Read the news, answer any club decisions, then press Continue to play the next match. You never pick the team: your manager does.',
  },
  squad: {
    title: 'The squad',
    body: 'Tap a player for their contract, chemistry and form. Chemistry matters: a team that gets on can beat a better one full of egos.',
  },
  transfers: {
    title: 'Transfers and scouting',
    body: 'Send scouts to a region, shortlist players to narrow their rating bands, then agree a fee with the club and a contract with the agent. The manager’s wishlist shows which positions need help.',
  },
  league: {
    title: 'Tables and cups',
    body: 'Follow every tier, the domestic cup and the continental cup. History shows your career so far, season by season.',
  },
  club: {
    title: 'Running the club',
    body: 'Build up the stadium, pick sponsors, hire the manager and staff, and set the ticket price. Building in the summer keeps the stands open for matches.',
  },
  finances: {
    title: 'The money',
    body: 'Your normal week shows regular income against regular costs, and flags any cost that takes too big a share. Below it, see where the money went this week, this season or in any past season. Staying in the red costs interest, then brings a transfer embargo, then forced sales.',
  },
};

export function tipsOn(g: GameState): boolean {
  return g.settings.tips !== false;
}
