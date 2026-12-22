import {
  type Banks,
  besideBoat,
  brokenPairs,
  check,
  everyone,
  groupOf,
  type Kind,
  MAX_TRIPS,
  type Refusal,
  type RiverData,
  row,
  START,
} from "../../../core/types/river-sim.ts";
import { shortest } from "../../../core/types/river-solve.ts";

// The pure part of the river board: who sits in the boat, the trips made, the
// pictures shown on the way, what lies where, and the hint. A trip goes when
// the core's `row` lets it, so the view and verify agree. No DOM, no i18n.

export type { Kind, RiverData };
export type Point = { x: number; y: number };
/** One picture: the banks, and who sits in the boat. */
export type Scene = { at: Banks; aboard: readonly Kind[] };
export type Play = Scene & { trips: readonly (readonly Kind[])[] };

const canRow = (d: RiverData, k: Kind) => d.rowers.includes(k);

/** A lone rower is needed on every trip, so they start in the boat. */
export const startOf = (d: RiverData): Play => ({
  at: START,
  aboard: d.rowers.length === 1 ? d.rowers : [],
  trips: [],
});

export const isAcross = (d: RiverData, { at }: Scene) => at.far === everyone(d);

const isHere = (d: RiverData, { at }: Scene, k: Kind) =>
  (besideBoat(d, at) & groupOf(d, [k])) !== 0;

/** `k` gets in or out of the boat; or why not. */
export function board(
  d: RiverData,
  play: Play,
  k: Kind,
): Play | "full" | "not-here" {
  if (!isHere(d, play, k)) return "not-here";
  const aboard = play.aboard.filter((o) => o !== k);
  if (aboard.length < play.aboard.length) return { ...play, aboard };
  if (aboard.length >= d.boat) return "full";
  return { ...play, aboard: [...aboard, k] };
}

/** The boat lands: rowers keep their seats, unless everyone is across. */
function land(d: RiverData, at: Banks, trip: readonly Kind[]): Scene {
  const scene = { at, aboard: trip.filter((k) => canRow(d, k)) };
  return isAcross(d, scene) ? { at, aboard: [] } : scene;
}

/** The boat rows over with the ones in it; or why it can't. */
export function go(d: RiverData, play: Play): Play | Refusal | "too-long" {
  if (play.trips.length >= MAX_TRIPS) return "too-long";
  const at = row(d, play.at, groupOf(d, play.aboard));
  if (typeof at === "string") return at;
  return {
    ...land(d, at, play.aboard),
    trips: [...play.trips, play.aboard],
  };
}

/** The unsafe pair the boat would leave behind, if any. */
export const leftBehind = (d: RiverData, { at, aboard }: Scene) =>
  brokenPairs(d, besideBoat(d, at) & ~groupOf(d, aboard))[0] ?? null;

const same = (a: Scene, b: Scene) =>
  a.at.far === b.at.far &&
  a.at.boat === b.at.boat &&
  a.aboard.join() === b.aboard.join();

/** `trip` on the seats of the boat: whoever sits there already stays put. */
function seated(aboard: readonly Kind[], trip: readonly Kind[]): Kind[] {
  const kept = aboard.filter((k) => trip.includes(k));
  return [...kept, ...trip.filter((k) => !kept.includes(k))];
}

/**
 * The pictures one trip adds after `from`: everyone seated, the boat over, and
 * landed; one that looks like the picture before it is left out, so a rower
 * alone gives a single one.
 */
export function picturesOf(
  d: RiverData,
  from: Scene,
  trip: readonly Kind[],
): Scene[] {
  const at = row(d, from.at, groupOf(d, trip));
  if (typeof at === "string") return [];
  const aboard = seated(from.aboard, trip);
  const all = [from, { at: from.at, aboard }, { at, aboard }];
  all.push(land(d, at, aboard));
  return all.filter((s, i) => i > 0 && !same(s, all[i - 1] ?? s));
}

/** The pictures of all the trips, from the start. */
export function scenesOf(
  d: RiverData,
  trips: readonly (readonly Kind[])[],
): Scene[] {
  const out: Scene[] = [startOf(d)];
  for (const trip of trips)
    out.push(...picturesOf(d, out[out.length - 1] ?? startOf(d), trip));
  return out;
}

export const submissionOf = (d: RiverData, play: Play) =>
  isAcross(d, play) ? { trips: play.trips } : null;

/** A review's trips, only when verify accepts them; else the start. */
export function reviewPlay(d: RiverData, submission: unknown): Play {
  const trips = (submission as { trips?: unknown } | null)?.trips;
  const ok =
    Array.isArray(trips) && trips.every(Array.isArray) && check(d, trips).ok;
  if (!ok) return startOf(d);
  return { at: { far: everyone(d), boat: 1 }, aboard: [], trips };
}

/** The next trip of a shortest way from here, made; null when there is none. */
export function nextHint(d: RiverData, play: Play): Play | null {
  const trip = shortest(d, play.at)?.[0];
  if (!trip) return null;
  const next = go(d, { ...play, aboard: seated(play.aboard, trip) });
  return typeof next === "string" ? null : next;
}

// ---- The picture, in units of one character ----

export const W = 5;
/** From one place on a bank to the next, and from one line to the next. */
const STEP = 1.08;
const LINE = 1.02;
/** The water between the banks. */
const RIVER = 2.5;
/** Half a character, and the room between two seats. */
const HALF = 0.5;
const SEAT = 0.98;
/** From the middle of the ones in the boat to the edge of the water. */
const DOCK = 0.6;

/** Places next to each other on a bank. */
const across = (d: RiverData) =>
  d.who.length <= 4 ? d.who.length : Math.ceil(d.who.length / 2);
export const bankOf = (d: RiverData) =>
  Math.ceil(d.who.length / across(d)) * LINE + 0.12;
export const downOf = (d: RiverData) => 2 * bankOf(d) + RIVER;
export const waterOf = (d: RiverData) => ({ y: bankOf(d), h: RIVER });

/** `k`'s own place on a bank: the same one on both sides. */
export function slotOf(d: RiverData, k: Kind, far: boolean): Point {
  const i = d.who.indexOf(k);
  const per = across(d);
  const line = Math.floor(i / per);
  const inLine = Math.min(per, d.who.length - line * per);
  return {
    x: W / 2 + ((i % per) - (inLine - 1) / 2) * STEP,
    y: (far ? 0 : bankOf(d) + RIVER) + 0.06 + (line + 0.5) * LINE,
  };
}

/** The middle of the ones sitting in the boat. */
export const boatAt = (d: RiverData, boat: 0 | 1): Point => ({
  x: W / 2,
  y: bankOf(d) + (boat ? DOCK : RIVER - DOCK - 0.05),
});
/** Seat `i`, from the boat's middle. */
export const seatX = (d: RiverData, i: number) => (i - (d.boat - 1) / 2) * SEAT;
/** Half the boat's length. */
export const hullOf = (d: RiverData) => (d.boat * SEAT) / 2 + 0.2;

/** The arrow that rows: in the free water ahead of the boat. */
export const arrowAt = (d: RiverData, boat: 0 | 1): Point => ({
  x: W / 2,
  y: bankOf(d) + RIVER / 2 + (boat ? 0.62 : -0.62),
});

export function placeOf(d: RiverData, scene: Scene, k: Kind): Point {
  const seat = scene.aboard.indexOf(k);
  if (seat < 0) return slotOf(d, k, (scene.at.far & groupOf(d, [k])) !== 0);
  const boat = boatAt(d, scene.at.boat);
  return { x: boat.x + seatX(d, seat), y: boat.y };
}

/** What a press means: someone, the arrow (anywhere in the free water), or
 * nothing. */
export function targetAt(
  d: RiverData,
  scene: Scene,
  p: Point,
): Kind | "go" | null {
  const near = (o: Point, x: number, y: number) =>
    Math.abs(p.x - o.x) <= x && Math.abs(p.y - o.y) <= y;
  const who = d.who.find((k) => near(placeOf(d, scene, k), HALF, HALF + 0.03));
  if (who) return who;
  return near(arrowAt(d, scene.at.boat), W / 2, 0.6) ? "go" : null;
}
