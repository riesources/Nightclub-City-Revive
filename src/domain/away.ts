import { getFurnitureDef } from '../data/furnitureCatalog';
import { tuning } from '../data/tuning';
import { coverCharge, tipFor } from './bar';
import { clone, computeLuxury, guestCapacity } from './club';
import type { ClubSlot, ClubState } from './types';

/**
 * What happens to a club nobody is looking at: the game was closed, the tab was
 * hidden, or the player is in another club. Guests freeze, so paid-for events
 * freeze with them, and a staffed club earns a small income (PROPOSED).
 */

/**
 * Push a running party or a booked celebrity back by the time spent away, so
 * neither runs out while no guests can arrive. Events that had already ended
 * before the player left are untouched. Mutates the draft.
 */
export function pauseEvents(draft: Pick<ClubSlot, 'party' | 'celebrity'>, leftAt: number, now: number): void {
  const gap = now - leftAt;
  if (gap <= 0) return;
  if (draft.party && draft.party.endsAt > leftAt) {
    draft.party.startsAt += gap;
    draft.party.endsAt += gap;
  }
  if (draft.celebrity && draft.celebrity.leavesAt > leftAt) {
    draft.celebrity.arrivesAt += gap;
    draft.celebrity.leavesAt += gap;
  }
}

/** Income per minute of an unattended club: a share of a full house. Needs a DJ booth and a staffed bar. */
export function awayRatePerMinute(club: Pick<ClubSlot, 'room' | 'furniture' | 'staff'>, popularity: number): number {
  const has = (kind: string) => club.furniture.some((f) => getFurnitureDef(f.catalogId)?.kind === kind);
  const staffed = club.staff.some((s) => s.role === 'bartender' && s.barId !== null);
  if (!has('dj') || !staffed) return 0;
  const visitMinutes = (tuning.guestVisitMinMs + tuning.guestVisitMaxMs) / 2 / 60_000;
  const perGuest = coverCharge(popularity) + tuning.drinkPrice + tipFor(tuning.happyThreshold, computeLuxury(club));
  return (guestCapacity(club) / visitMinutes) * perGuest * tuning.awayIncomeShare;
}

/** Cash waiting after `ms` away. Nothing for short breaks; capped so long absences do not break the economy. */
export function awayEarnings(club: Pick<ClubSlot, 'room' | 'furniture' | 'staff'>, popularity: number, ms: number): number {
  if (!(ms >= tuning.awayMinMs)) return 0;
  return Math.floor((Math.min(ms, tuning.awayMaxMs) / 60_000) * awayRatePerMinute(club, popularity));
}

/** Catch the club you are in up with time spent away. Away income is cash only: no XP, no lifetime earnings. */
export function resumeClub(state: ClubState, leftAt: number, now: number): { state: ClubState; earned: number } {
  const draft = clone(state);
  pauseEvents(draft, leftAt, now);
  const earned = awayEarnings(state, state.popularity, now - leftAt);
  draft.cash += earned;
  draft.lastPlayedAt = now;
  return { state: draft, earned };
}
