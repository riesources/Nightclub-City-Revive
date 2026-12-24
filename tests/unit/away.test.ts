import { describe, expect, it } from 'vitest';
import { LOCATIONS } from '../../src/data/locations';
import { PARTIES } from '../../src/data/parties';
import { LEVEL_TITLES, MAX_LEVEL } from '../../src/data/progression';
import { tuning } from '../../src/data/tuning';
import { awayEarnings, awayRatePerMinute, pauseEvents, resumeClub } from '../../src/domain/away';
import { createNewClub } from '../../src/domain/club';
import { Game, type GameEvent } from '../../src/domain/game';
import { createRng } from '../../src/domain/rng';
import type { ClubState } from '../../src/domain/types';
import { waitingIncome } from '../../src/domain/world';
import { LocalSaveRepository, MemoryStore, SAVE_KEY } from '../../src/persistence/localSaveRepository';

const T0 = 1_000_000;
const HOUR = 3_600_000;
const party = PARTIES[0];
const rich = (): ClubState => ({ ...createNewClub(T0), level: 12, cash: 1_000_000 });
const play = (g: Game, from: number, ms: number) => {
  for (let t = from; t <= from + ms; t += 50) g.tick(t);
  return from + ms;
};

describe('parties and celebrities wait for you', () => {
  it('a hidden tab pauses the party instead of failing it', () => {
    const g = new Game(rich(), createRng(3));
    const ended: GameEvent[] = [];
    g.on((e) => e.type === 'partyEnded' && ended.push(e));
    g.startParty(party.id, T0);
    const left = play(g, T0, 10_000);
    const remaining = g.state.party!.endsAt - left;
    g.tick(left + HOUR);
    expect(ended).toHaveLength(0);
    expect(g.state.party!.endsAt - (left + HOUR)).toBe(remaining);
  });

  it('a party waits in the club you left and carries on when you return', () => {
    const g = new Game(rich(), createRng(3));
    g.startParty(party.id, T0);
    let t = play(g, T0, 10_000);
    const remaining = g.state.party!.endsAt - t;
    expect(g.buyLocation('main_street', t).ok).toBe(true);
    t = play(g, t, party.durationMs * 2);
    expect(g.travel('dj_alley', t).ok).toBe(true);
    expect(g.state.party!.endsAt - t).toBe(remaining);
  });

  it('events that were already over before you left are not extended', () => {
    const s = { party: { id: party.id, startsAt: 0, endsAt: 100, guests: 0 }, celebrity: { id: 'x', arrivesAt: 0, leavesAt: 100 } };
    pauseEvents(s, 100, 5000);
    expect(s.party.endsAt).toBe(100);
    expect(s.celebrity.leavesAt).toBe(100);
  });

  it('guests carry on after a freeze instead of all timing out', () => {
    const g = new Game(rich(), createRng(3));
    g.startSet('pop', T0);
    const left = play(g, T0, 30_000);
    const before = g.sim.guests.length;
    const pop = g.state.popularity;
    expect(before).toBeGreaterThan(3);
    g.tick(left + HOUR);
    expect(g.sim.guests.filter((x) => x.state !== 'LEAVING').length).toBeGreaterThan(before / 2);
    expect(g.state.popularity).toBe(pop);
  });
});

describe('away income', () => {
  it('needs a DJ booth and a staffed bar, ignores short breaks, and stops at the cap', () => {
    const s = createNewClub(T0);
    expect(awayRatePerMinute(s, 10)).toBeGreaterThan(0);
    expect(awayRatePerMinute({ ...s, staff: [] }, 10)).toBe(0);
    expect(awayRatePerMinute({ ...s, furniture: s.furniture.filter((f) => f.catalogId !== 'dj_starter') }, 10)).toBe(0);
    expect(awayEarnings(s, 10, tuning.awayMinMs - 1)).toBe(0);
    expect(awayEarnings(s, 10, tuning.awayMaxMs * 5)).toBe(awayEarnings(s, 10, tuning.awayMaxMs));
    expect(awayEarnings(s, 10, -HOUR)).toBe(0);
  });

  it('pays cash only, never XP or lifetime earnings', () => {
    const s = createNewClub(T0);
    const r = resumeClub(s, T0, T0 + HOUR);
    expect(r.earned).toBeGreaterThan(0);
    expect(r.state.cash).toBe(s.cash + r.earned);
    expect(r.state.xp).toBe(0);
    expect(r.state.totalEarned).toBe(0);
  });

  it('a parked club pays once, on arrival', () => {
    const g = new Game(rich(), createRng(3));
    g.buyLocation('main_street', T0);
    const waiting = waitingIncome(g.state, 'dj_alley', T0 + HOUR);
    expect(waiting).toBeGreaterThan(0);
    const cash = g.state.cash;
    g.travel('dj_alley', T0 + HOUR);
    expect(g.state.cash).toBe(cash + waiting);
    g.travel('main_street', T0 + HOUR);
    g.travel('dj_alley', T0 + HOUR);
    expect(g.state.cash).toBe(cash + waiting); // hopping between clubs earns nothing extra
  });

  it('the save remembers when the club last ran, not when it was written', () => {
    const g = new Game(createNewClub(T0), createRng(3));
    const left = play(g, T0, 1000);
    const store = new MemoryStore();
    new LocalSaveRepository(store, () => left + HOUR).save(g.snapshot());
    expect(JSON.parse(store.getItem(SAVE_KEY)!).lastPlayedAt).toBe(left);
  });
});

describe('v9 -> v10 migration', () => {
  it('adds goals, daily rewards and away times', () => {
    const g = new Game(rich(), createRng(1));
    g.buyLocation('main_street', T0);
    const old = JSON.parse(JSON.stringify({ ...g.state, schemaVersion: 9, savedAt: T0 }));
    for (const k of ['goals', 'daily', 'lastPlayedAt']) delete old[k];
    delete old.parkedClubs.dj_alley.parkedAt;
    const r = new LocalSaveRepository(new MemoryStore()).parse(JSON.stringify(old));
    if (r.status !== 'ok') throw new Error(JSON.stringify(r));
    expect(r.state.goals).toEqual({});
    expect(r.state.daily).toEqual({ day: null, streak: 0 });
    expect(r.state.lastPlayedAt).toBe(T0);
    expect(r.state.parkedClubs.dj_alley.parkedAt).toBe(T0);
  });
});

describe('level ladder', () => {
  it('reaches every place on the map and has a title for each level', () => {
    for (const l of LOCATIONS) expect(l.requiredLevel).toBeLessThanOrEqual(MAX_LEVEL);
    expect(LEVEL_TITLES).toHaveLength(MAX_LEVEL + 1);
  });
});
