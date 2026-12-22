import {
  type Banks,
  besideBoat,
  everyone,
  type Group,
  groupOf,
  type Kind,
  levelProblem,
  type RiverData,
  row,
  START,
  sizeOf,
} from "./river-sim.ts";

// The shortest way across, for the solution, the hints and the level check: a
// breadth-first search over who is where. Eight characters and a boat make
// 512 states at most, so it always ends and needs no budget.

/** The parts of `g` that fill at most `seats` seats, the fullest first. */
export function loadsOf(g: Group, seats: number): Group[] {
  const out: Group[] = [];
  for (let part = g; part; part = (part - 1) & g)
    if (sizeOf(part) <= seats) out.push(part);
  return out.sort((a, b) => sizeOf(b) - sizeOf(a) || a - b);
}

export const kindsOf = (d: RiverData, g: Group): Kind[] =>
  d.who.filter((_, i) => g & (1 << i));

const keyOf = ({ far, boat }: Banks) => far * 2 + boat;

/**
 * The fewest trips that bring everyone across from `from`, or null. Of those,
 * the way with the fewest passengers, so that nobody goes along for a ride.
 */
export function shortest(d: RiverData, from: Banks = START): Kind[][] | null {
  type Node = {
    at: Banks;
    trip: Group;
    back: Node | null;
    trips: number;
    seats: number;
  };
  const first: Node = { at: from, trip: 0, back: null, trips: 0, seats: 0 };
  const seen = new Map([[keyOf(from), first]]);
  // A map also gives the ones added on the way, so it is the queue as well.
  for (const node of seen.values()) {
    if (node.at.far === everyone(d)) {
      const trips: Kind[][] = [];
      for (let n = node; n.back; n = n.back) trips.unshift(kindsOf(d, n.trip));
      return trips;
    }
    for (const trip of loadsOf(besideBoat(d, node.at), d.boat)) {
      const at = row(d, node.at, trip);
      if (typeof at === "string") continue;
      const trips = node.trips + 1;
      const seats = node.seats + sizeOf(trip);
      const old = seen.get(keyOf(at));
      const next = { at, trip, back: node, trips, seats };
      if (!old) seen.set(keyOf(at), next);
      else if (old.trips === trips && old.seats > seats)
        Object.assign(old, next);
    }
  }
  return null;
}

/** The most trips of an easy level: over, back, over, back, over. */
const EASY_TRIPS = 5;

/**
 * Whether the way across is a plain one: a few trips, and only a lone rower
 * ever comes back, so nobody has to be taken back to where they came from.
 * Every easy level is like this.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as RiverData;
  const rowers = groupOf(d, d.rowers);
  const cross = (at: Banks, left: number): boolean => {
    if (at.far === everyone(d)) return true;
    if (left === 0) return false;
    return loadsOf(besideBoat(d, at), at.boat ? 1 : d.boat).some((trip) => {
      if (at.boat && !(trip & rowers)) return false;
      const next = row(d, at, trip);
      return typeof next !== "string" && cross(next, left - 1);
    });
  };
  return cross(START, EASY_TRIPS);
}
