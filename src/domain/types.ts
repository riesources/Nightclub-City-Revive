import type { AvatarAppearance } from '../data/appearanceCatalog';

export const SCHEMA_VERSION = 10;

/**
 * The first four are CONFIRMED (GameYum guide: club mix, hip hop, electronica,
 * pop). House and Latin are PROPOSED extra mixes added for variety.
 */
export const GENRES = ['club_mix', 'hiphop', 'electronic', 'pop', 'house', 'latin'] as const;
export type Genre = (typeof GENRES)[number];
export const GENRE_LABELS: Record<Genre, string> = {
  club_mix: 'Club Mix',
  hiphop: 'Hip-Hop',
  electronic: 'Electronic',
  pop: 'Pop',
  house: 'House',
  latin: 'Latin',
};

export interface GridPoint {
  col: number;
  row: number;
}

/** 0 = default, then quarter turns. Odd facings swap the footprint (4 directions). */
export type Facing = 0 | 1 | 2 | 3;

export interface FurnitureInstance {
  id: string;
  catalogId: string;
  col: number;
  row: number;
  facing: Facing;
}

export interface StaffMember {
  id: string;
  /** CONFIRMED roles (Workers panel): Bar Tender / Bouncer, switchable. */
  role: 'bartender' | 'bouncer';
  name: string;
  /** Furniture id of the bar this bartender works, or null if unassigned. */
  barId: string | null;
  /** Bouncers only: the tile they stand on; they cover an area around it. */
  post: GridPoint | null;
  /** Bartenders only: 'tricks' = bigger tips, 'speed' = faster service (CONFIRMED options). */
  mode: 'speed' | 'tricks';
}

export interface DJState {
  genre: Genre;
  /** Absolute epoch-ms timestamps so timers survive tab suspension and reloads. */
  setStartedAt: number | null;
  setEndsAt: number | null;
  lastDropBassAt: number | null;
  lastDedicateAt: number | null;
}

/** The per-club part of the state, parked while you are in another club. */
export interface ClubSlot {
  clubName: string;
  room: { cols: number; rows: number };
  furniture: FurnitureInstance[];
  staff: StaffMember[];
  stock: { drinks: number };
  stats: { drinksSold: number; guestsVisited: number; tipsEarned: number };
  party: { id: string; startsAt: number; endsAt: number; guests: number } | null;
  celebrity: { id: string; arrivesAt: number; leavesAt: number } | null;
  /** When you left this club: its events pause and its away income counts from here. */
  parkedAt: number;
}

/** Persisted club state. Transient simulation data (guests, paths, queues) is never saved. */
export interface ClubState {
  schemaVersion: number;
  cash: number;
  totalEarned: number;
  xp: number;
  level: number;
  popularity: number;
  room: { cols: number; rows: number };
  furniture: FurnitureInstance[];
  staff: StaffMember[];
  appearance: AvatarAppearance;
  dj: DJState;
  stock: { drinks: number };
  stats: { drinksSold: number; guestsVisited: number; tipsEarned: number };
  tutorialDismissed: boolean;
  /** Celebrity id -> number of completed visits (the celebrity wall). */
  celebrityWall: Record<string, number>;
  /** The booked celebrity, if any. Absolute timestamps so reloads stay consistent. */
  celebrity: { id: string; arrivesAt: number; leavesAt: number } | null;
  /** The running party, if any (absolute timestamps; guest count persists). */
  party: { id: string; startsAt: number; endsAt: number; guests: number } | null;
  /** Party id -> number of successful parties. */
  partyHistory: Record<string, number>;
  /** Shown top-right like the original's "Aaron's Club" (S10). */
  clubName: string;
  /** Celebrities marked with "Wish" on their card. */
  celebWishes: string[];
  /** Stored furniture: catalogue id -> count (the original's Inventory tab, S9). */
  inventory: Record<string, number>;
  /** The location of the club you are in (the per-club fields above belong to it). */
  location: string;
  /** Your other clubs, parked by location id until you travel back. */
  parkedClubs: Record<string, ClubSlot>;
  /** Goal id -> tiers already claimed. */
  goals: Record<string, number>;
  /** Daily reward: the last local day claimed (see localDay) and the streak it reached. */
  daily: { day: number | null; streak: number };
  /** The last moment the club was actually running. */
  lastPlayedAt: number;
  /** Monotonic counter for stable ids. */
  nextId: number;
  savedAt: number;
}

export type Result<T = ClubState> = { ok: true; state: T } | { ok: false; reason: string };

export const ok = <T,>(state: T): Result<T> => ({ ok: true, state });
export const fail = <T = ClubState,>(reason: string): Result<T> => ({ ok: false, reason });
