import { describe, expect, it } from 'vitest';
import { DAILY_REWARDS, GOALS } from '../../src/data/goals';
import { drinkPriceAt, serveDrink } from '../../src/domain/bar';
import { createNewClub } from '../../src/domain/club';
import { Game } from '../../src/domain/game';
import { claimDaily, claimGoal, dailyStatus, goalStatuses, goalValue, localDay, rewardsWaiting } from '../../src/domain/goals';
import { createRng } from '../../src/domain/rng';
import { tuning } from '../../src/data/tuning';
import { buyLocation } from '../../src/domain/world';
import { validateState } from '../../src/persistence/validate';

const DAY = 86_400_000;
const NOON = new Date(2026, 5, 10, 12).getTime();

describe('goals', () => {
  it('tiers rise in target and reward', () => {
    for (const g of GOALS)
      g.tiers.forEach((t, i) => {
        if (i) {
          expect(t.target).toBeGreaterThan(g.tiers[i - 1].target);
          expect(t.reward).toBeGreaterThan(g.tiers[i - 1].reward);
        }
      });
  });

  it('pays each tier exactly once and only when reached', () => {
    const s = createNewClub(0);
    expect(claimGoal(s, 'guests').ok).toBe(false);
    s.stats.guestsVisited = GOALS[0].tiers[0].target;
    const a = claimGoal(s, 'guests');
    if (!a.ok) throw new Error(a.reason);
    expect(a.state.cash).toBe(s.cash + GOALS[0].tiers[0].reward);
    expect(claimGoal(a.state, 'guests').ok).toBe(false);
    expect(claimGoal(a.state, 'nope').ok).toBe(false);
    expect(validateState(JSON.parse(JSON.stringify(a.state))).ok).toBe(true);
    const done = { ...s, goals: { guests: GOALS[0].tiers.length } };
    expect(goalStatuses(done)[0].tier).toBe(null);
    expect(claimGoal(done, 'guests').ok).toBe(false);
  });

  it('counts guests across every club you own', () => {
    const s = { ...createNewClub(0), level: 12, cash: 1_000_000 };
    s.stats.guestsVisited = 40;
    const r = buyLocation(s, 'main_street', 0);
    if (!r.ok) throw new Error(r.reason);
    r.state.stats.guestsVisited = 5;
    expect(goalValue(r.state, 'guests')).toBe(45);
    expect(goalValue(r.state, 'clubs')).toBe(2);
  });

  it('rejects tampered saves', () => {
    const base = JSON.parse(JSON.stringify(createNewClub(0)));
    expect(validateState({ ...base, goals: { guests: 99 } }).ok).toBe(false);
    expect(validateState({ ...base, goals: { nope: 1 } }).ok).toBe(false);
    expect(validateState({ ...base, daily: { day: 'x', streak: 1 } }).ok).toBe(false);
  });
});

describe('daily rewards', () => {
  it('once a day, growing with the streak, restarting after a missed day', () => {
    const s = createNewClub(0);
    expect(rewardsWaiting(s, NOON)).toBe(1);
    const d1 = claimDaily(s, NOON);
    if (!d1.ok) throw new Error(d1.reason);
    expect(d1.state.cash).toBe(s.cash + DAILY_REWARDS[0]);
    expect(claimDaily(d1.state, NOON + 60_000).ok).toBe(false);
    expect(claimDaily(d1.state, NOON - DAY).ok).toBe(false); // clock turned back
    const d2 = claimDaily(d1.state, NOON + DAY);
    if (!d2.ok) throw new Error(d2.reason);
    expect(d2.state.daily).toEqual({ day: localDay(NOON + DAY), streak: 2 });
    expect(dailyStatus(d2.state, NOON + 3 * DAY).streak).toBe(1);
  });
});

describe('bars are worth buying', () => {
  it('fancier bars charge more per drink, up to a cap', () => {
    expect(drinkPriceAt(0)).toBe(tuning.drinkPrice);
    expect(drinkPriceAt(110)).toBe(tuning.drinkPrice + 11);
    expect(drinkPriceAt(100_000)).toBe(tuning.drinkPrice + tuning.barPriceMaxBonus);
    const r = serveDrink(createNewClub(0), { id: 'a', status: 'pending' }, 60, 0, 0, 1, 20);
    expect(r.ok && r.paid).toBe(20);
  });

  it('in a full club a second bar sells clearly more drinks', () => {
    const sold = (bars: number) => {
      const s = createNewClub(0);
      s.room = { cols: 16, rows: 16 };
      s.popularity = 600;
      s.stock.drinks = 100_000;
      if (bars > 1) {
        s.furniture.push({ id: 'b2', catalogId: 'bar_basic', col: 12, row: 8, facing: 0 });
        s.staff.push({ id: 'w2', role: 'bartender', name: 'Jade', barId: 'b2', post: null, mode: 'speed' });
      }
      const g = new Game(s, createRng(3));
      g.startSet('pop', 1e6);
      for (let t = 1e6; t < 1e6 + 8 * 60_000; t += 100) g.tick(t);
      return g.state.stats.drinksSold;
    };
    expect(sold(2)).toBeGreaterThan(sold(1) * 1.2);
  });
});
