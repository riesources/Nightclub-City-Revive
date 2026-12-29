import type { HairStyle } from './appearanceCatalog';
import type { Genre } from '../domain/types';

/**
 * Club locations for the world map.
 * CONFIRMED (S11): the original had a map of districts joined by roads, with star
 * ratings, locks, NEW badges and VACANCY signs; the first club was the biggest,
 * and locations unlocked by level.
 * Places not built yet are shown greyed out (`playable: false`).
 * PROPOSED: every price, level, theme palette, signature mix and guest look below.
 */
export interface LocationTheme {
  wallRight: number;
  wallLeft: number;
  floor: number;
  kerb: [number, number];
  asphalt: [number, number];
  lane: number;
  /** Second floor colour: tiles alternate in a checkerboard. */
  floorAlt?: number;
  /** Wall stripe colour: vertical stripes instead of bottle alcoves. */
  wallStripe?: number;
  /** Wood panelling: narrow vertical boards, with gold records hung on the wall. */
  wallBoards?: number;
  /** Glow colour of a ruined marble colonnade with torches, open to the night sky. */
  wallArches?: number;
  /** Light colour of digital walls: a skyline drawn in light, with circuit traces above. */
  wallCircuit?: number;
  /** Glowing lines between the floor tiles; the street lamps match. */
  gridLine?: number;
  /** Brass colour of riveted copper walls with pipes, gears, gauges and a tower clock. */
  wallCopper?: number;
  /** Street lamp light; warm white if not set. */
  lamp?: number;
  /** How the floor is laid: a checkerboard (default), planks running one way, or cobblestones. */
  floorPattern?: 'checker' | 'planks' | 'cobbles';
}

export interface LocationDef {
  id: string;
  name: string;
  tagline: string;
  /** Level needed to buy. */
  requiredLevel: number;
  price: number;
  /** False for places drawn on the map that are not built yet. */
  playable: boolean;
  theme: LocationTheme;
  /** The mix locals love: a small tip bonus while it plays. */
  signatureMix: Genre;
  /** Hair and hat styles over-represented in the local crowd. */
  guestHair: HairStyle[];
  /** Map position (percent of the map box). */
  pos: { x: number; y: number };
}

export const LOCATION_TIP_BONUS = 1.12;
export const GUEST_BIAS_PERCENT = 35;
export const STARTER_LOCATION = 'dj_alley';

const theme = (wallRight: number, wallLeft: number, floor: number, kerb: [number, number], asphalt: [number, number], lane: number, extra: Partial<LocationTheme> = {}): LocationTheme => ({ wallRight, wallLeft, floor, kerb, asphalt, lane, ...extra });

export const LOCATIONS: LocationDef[] = [
  { id: 'dj_alley', name: 'DJ Alley', tagline: 'Where it all starts', requiredLevel: 0, price: 0, playable: true, signatureMix: 'club_mix', guestHair: [], pos: { x: 12, y: 80 }, theme: theme(0x4a2744, 0x34264f, 0x45464e, [0x4a4b58, 0x42434f], [0x1d1e26, 0x191a21], 0xe8c15a) },
  { id: 'main_street', name: 'Main Street', tagline: 'Blue lights, big crowds', requiredLevel: 5, price: 20_000, playable: true, signatureMix: 'house', guestHair: ['fedora', 'cap'], pos: { x: 41, y: 78 }, theme: theme(0x1d3f6b, 0x16305a, 0x23252d, [0x4d5d78, 0x44536c], [0x1a2230, 0x161d2a], 0xf4f4f8, { floorAlt: 0xe4e7ee, wallStripe: 0x2a5aa0 }) },
  { id: 'twilight_acropolis', name: 'Twilight Acropolis', tagline: 'Marble ruins under a crescent moon', requiredLevel: 8, price: 40_000, playable: true, signatureMix: 'hiphop', guestHair: ['mohawk', 'long', 'spiky'], pos: { x: 16, y: 50 }, theme: theme(0x2e2258, 0x241a48, 0x6d6686, [0x4a4352, 0x423b4a], [0x1b1620, 0x16121a], 0xb85cff, { floorAlt: 0x575070, wallArches: 0xb85cff }) },
  { id: 'nashville', name: 'Nashville', tagline: 'Brick, neon and a stage', requiredLevel: 10, price: 60_000, playable: true, signatureMix: 'pop', guestHair: ['cap', 'ponytail', 'fedora'], pos: { x: 44, y: 46 }, theme: theme(0x5b3a28, 0x45291c, 0x8f5f31, [0x5d4f45, 0x54473d], [0x211c19, 0x1b1714], 0xffb347, { floorAlt: 0x7e5128, floorPattern: 'planks', wallBoards: 0x6b4630 }) },
  { id: 'neon_grid', name: 'Neon Grid City', tagline: 'Glowing lines in the dark', requiredLevel: 12, price: 90_000, playable: true, signatureMix: 'electronic', guestHair: ['spiky', 'mohawk', 'beanie'], pos: { x: 83, y: 80 }, theme: theme(0x0f3a4a, 0x0a2c3a, 0x0a1620, [0x12303c, 0x0f2933], [0x0a151c, 0x081117], 0x19d7ff, { wallCircuit: 0x19d7ff, gridLine: 0x19d7ff }) },
  { id: 'gaslight', name: 'Gaslight District', tagline: 'Brass, steam and green gas lamps', requiredLevel: 15, price: 130_000, playable: true, signatureMix: 'electronic', guestHair: ['tophat', 'goggles', 'tophat', 'bun'], pos: { x: 20, y: 22 }, theme: theme(0x7a5230, 0x5f3f26, 0x4a433a, [0x4c4a3e, 0x434136], [0x24241f, 0x1e1e1a], 0xc89a4a, { floorPattern: 'cobbles', wallCopper: 0xc89a4a, lamp: 0x9affaa }) },
  { id: 'las_vegas', name: 'Las Vegas', tagline: 'Bright lights (coming later)', requiredLevel: 18, price: 0, playable: false, signatureMix: 'club_mix', guestHair: [], pos: { x: 47, y: 20 }, theme: theme(0x4a2744, 0x34264f, 0x45464e, [0x4a4b58, 0x42434f], [0x1d1e26, 0x191a21], 0xe8c15a) },
  { id: 'new_york', name: 'New York', tagline: 'The big city (coming later)', requiredLevel: 20, price: 0, playable: false, signatureMix: 'club_mix', guestHair: [], pos: { x: 70, y: 28 }, theme: theme(0x4a2744, 0x34264f, 0x45464e, [0x4a4b58, 0x42434f], [0x1d1e26, 0x191a21], 0xe8c15a) },
  { id: 'tokyo', name: 'Tokyo', tagline: 'After-hours (coming later)', requiredLevel: 25, price: 0, playable: false, signatureMix: 'club_mix', guestHair: [], pos: { x: 88, y: 42 }, theme: theme(0x4a2744, 0x34264f, 0x45464e, [0x4a4b58, 0x42434f], [0x1d1e26, 0x191a21], 0xe8c15a) },
];

export const getLocation = (id: string): LocationDef | undefined => LOCATIONS.find((l) => l.id === id);

/** Road links drawn on the map (pairs of location ids). */
export const MAP_ROADS: [string, string][] = [
  ['dj_alley', 'main_street'],
  ['main_street', 'nashville'],
  ['nashville', 'twilight_acropolis'],
  ['twilight_acropolis', 'gaslight'],
  ['nashville', 'las_vegas'],
  ['nashville', 'new_york'],
  ['new_york', 'tokyo'],
  ['main_street', 'neon_grid'],
];
