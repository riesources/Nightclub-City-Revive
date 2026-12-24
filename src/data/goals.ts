/**
 * Goals and daily rewards. The original had missions, but no source gives their
 * rules or numbers, so everything here is PROPOSED.
 */
export type GoalMetric = 'guests' | 'drinks' | 'earned' | 'popularity' | 'luxury' | 'parties' | 'celebrities' | 'clubs';

export interface GoalDef {
  id: GoalMetric;
  name: string;
  /** `{n}` is replaced by the current tier's target. */
  text: string;
  tiers: { target: number; reward: number }[];
}

const tiers = (...t: [number, number][]) => t.map(([target, reward]) => ({ target, reward }));

export const GOALS: readonly GoalDef[] = [
  { id: 'guests', name: 'Full House', text: 'Welcome {n} guests', tiers: tiers([25, 300], [150, 800], [600, 2500], [2500, 8000], [10_000, 25_000]) },
  { id: 'drinks', name: 'Last Orders', text: 'Sell {n} drinks', tiers: tiers([25, 300], [200, 900], [1000, 3000], [4000, 9000], [15_000, 28_000]) },
  { id: 'earned', name: 'Money Maker', text: 'Earn ${n} from guests', tiers: tiers([1000, 250], [10_000, 1200], [50_000, 4000], [200_000, 12_000], [1_000_000, 40_000]) },
  { id: 'popularity', name: 'Talk of the Town', text: 'Reach {n} popularity', tiers: tiers([50, 400], [200, 1500], [500, 5000], [1000, 15_000]) },
  { id: 'luxury', name: 'High Roller', text: 'Reach {n} luxury in one club', tiers: tiers([200, 500], [500, 1800], [1200, 6000], [3000, 18_000]) },
  { id: 'parties', name: 'Party Starter', text: 'Hit the guest goal at {n} parties', tiers: tiers([1, 600], [5, 2500], [15, 8000], [40, 20_000]) },
  { id: 'celebrities', name: 'A-List', text: 'Host {n} celebrity visits', tiers: tiers([1, 600], [5, 2500], [15, 8000], [40, 20_000]) },
  { id: 'clubs', name: 'City Empire', text: 'Own {n} clubs', tiers: tiers([2, 5000], [3, 10_000], [4, 20_000]) },
];

/** Daily reward by streak day; day 7 repeats weekly. Grows 10% per level. */
export const DAILY_REWARDS: readonly number[] = [300, 450, 600, 800, 1000, 1300, 3000];
export const DAILY_LEVEL_BONUS = 0.1;
