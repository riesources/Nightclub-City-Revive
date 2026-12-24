import { DAILY_LEVEL_BONUS, DAILY_REWARDS, GOALS, type GoalDef, type GoalMetric } from '../data/goals';
import { clone, computeLuxury } from './club';
import { fail, ok, type ClubState, type Result } from './types';

const total = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

/** Progress is read from the save itself, so everything done before goals existed counts. */
export function goalValue(state: ClubState, metric: GoalMetric): number {
  const parked = Object.values(state.parkedClubs);
  switch (metric) {
    case 'guests':
      return parked.reduce((n, c) => n + c.stats.guestsVisited, state.stats.guestsVisited);
    case 'drinks':
      return parked.reduce((n, c) => n + c.stats.drinksSold, state.stats.drinksSold);
    case 'earned':
      return state.totalEarned;
    case 'popularity':
      return state.popularity;
    case 'luxury':
      return Math.max(computeLuxury(state), ...parked.map(computeLuxury));
    case 'parties':
      return total(state.partyHistory);
    case 'celebrities':
      return total(state.celebrityWall);
    case 'clubs':
      return 1 + parked.length;
  }
}

export interface GoalStatus {
  def: GoalDef;
  /** Tiers already claimed. */
  claimed: number;
  /** The tier being worked on, or null when every tier is claimed. */
  tier: { target: number; reward: number } | null;
  value: number;
  ready: boolean;
}

export function goalStatuses(state: ClubState): GoalStatus[] {
  return GOALS.map((def) => {
    const claimed = state.goals[def.id] ?? 0;
    const tier = def.tiers[claimed] ?? null;
    const value = goalValue(state, def.id);
    return { def, claimed, tier, value, ready: tier !== null && value >= tier.target };
  });
}

/** Claim the current tier of a goal. Rewards are cash only, like level rewards. */
export function claimGoal(state: ClubState, id: string): Result {
  const g = goalStatuses(state).find((x) => x.def.id === id);
  if (!g) return fail('Unknown goal');
  if (!g.tier) return fail('This goal is complete');
  if (!g.ready) return fail('Not there yet');
  const draft = clone(state);
  draft.cash += g.tier.reward;
  draft.goals[id] = g.claimed + 1;
  return ok(draft);
}

/** The player's local calendar day as a whole number, so streaks turn over at their midnight. */
export function localDay(now: number): number {
  return Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 86_400_000);
}

export interface DailyStatus {
  ready: boolean;
  /** The streak day being claimed today, or the last claimed one (1-based). */
  streak: number;
  reward: number;
}

export function dailyReward(streak: number, level: number): number {
  return Math.round(DAILY_REWARDS[(streak - 1) % DAILY_REWARDS.length] * (1 + level * DAILY_LEVEL_BONUS));
}

/** One claim per local day. Missing a day restarts the streak; turning the clock back gives nothing. */
export function dailyStatus(state: ClubState, now: number): DailyStatus {
  const today = localDay(now);
  const { day, streak } = state.daily;
  if (day !== null && today <= day) return { ready: false, streak, reward: dailyReward(Math.max(1, streak), state.level) };
  const next = day !== null && today === day + 1 ? streak + 1 : 1;
  return { ready: true, streak: next, reward: dailyReward(next, state.level) };
}

export function claimDaily(state: ClubState, now: number): Result {
  const d = dailyStatus(state, now);
  if (!d.ready) return fail('Come back tomorrow for your next reward');
  const draft = clone(state);
  draft.cash += d.reward;
  draft.daily = { day: localDay(now), streak: d.streak };
  return ok(draft);
}

/** How many rewards are waiting (the badge on the Goals button). */
export function rewardsWaiting(state: ClubState, now: number): number {
  return goalStatuses(state).filter((g) => g.ready).length + (dailyStatus(state, now).ready ? 1 : 0);
}
