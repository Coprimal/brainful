import type { VerifyResult } from "./common.ts";

// The rules of the "acorn" type, pure and without zod, for acorn.ts and the
// client view. The acorn is one point; a rope only keeps it no further from
// its pin than its length, with a little give. Time goes in ticks. The numbers
// of the movement are part of every level: with one changed, stored solutions
// stop working. Only + - * / and Math.sqrt, abs and max here, which give the
// same bits in every engine.

export const WIDTH = 360;
export const HEIGHT = 480;
/** Seconds a tick stands for. */
const H = 1 / 120;
export const GRAVITY = 2000;
/** How long a fan's puff lasts, in ticks. */
export const PUFF = 54;
/** After so many ticks since the last action the acorn is put at rest. */
export const MAX_SWING = 3_600;
export const MAX_MOVES = 30;
/** All ticks of a run, the movement after the last action too. */
export const MAX_TICKS = 20_000;
/** Things nearer than this overlap or are hard to tell apart. */
export const APART = 44;
/** The longest rope: the board's diagonal. */
const MAX_LENGTH = 600;
export const GEM_REACH = 26;
export const BUBBLE_REACH = 30;
export const BASKET_REACH = 28;
/** So far outside the board the acorn is lost. */
const OUTSIDE = 40;

export type Place = [x: number, y: number];
export type Side = "left" | "right";
/** `wait`: ticks the acorn has moved since the action before. */
export type Move = [wait: number, action: string];
export type AcornData = {
  /** Pin x, y and length. */
  ropes: [number, number, number][];
  /** x, y and radius. */
  rings: [number, number, number][];
  bubbles: Place[];
  /** y, and the side it stands on; it blows to the other one. */
  fans: [number, Side][];
  gems: Place[];
  basket: Place;
  solution: Move[];
};

export type Rope = {
  readonly x: number;
  readonly y: number;
  readonly l: number;
};
/** By slot: the level's ropes, then one of each ring. Null: cut, or not yet there. */
export type Ropes = readonly (Rope | null)[];

export type State = {
  x: number;
  y: number;
  /** Its place one tick ago. */
  px: number;
  py: number;
  gravity: number;
  ropes: (Rope | null)[];
  /** In a bubble. */
  held: boolean;
  /** Not used up yet. */
  rings: boolean[];
  bubbles: boolean[];
  gems: boolean[];
  /** The fan that blows, and for how many more ticks. */
  fan: number;
  blow: number;
  /** Ticks in a row it has hardly moved. */
  calm: number;
  out: "rest" | "move" | "solved" | "lost";
  /** Ticks since the last action: the `wait` of a move made now. */
  wait: number;
  /** All ticks so far. */
  ticks: number;
};

const dist2 = (ax: number, ay: number, bx: number, by: number) =>
  (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

/**
 * Where the acorn hangs still: the lowest point (in a bubble the highest) that
 * every whole rope reaches; null when there is none, or no rope.
 */
export function common(ropes: Ropes, held: boolean): Place | null {
  const whole = ropes.filter((r) => r !== null);
  const down = held ? -1 : 1;
  // Straight under a pin, or where two circles cross.
  const places = whole.map((r): Place => [r.x, r.y + down * r.l]);
  whole.forEach((a, i) => {
    for (const b of whole.slice(i + 1)) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2);
      if (d2 === 0 || d > a.l + b.l) continue;
      const m = (a.l * a.l - b.l * b.l + d2) / (2 * d);
      const h2 = a.l * a.l - m * m;
      if (h2 < 0) continue;
      const h = Math.sqrt(h2);
      for (const side of [1, -1])
        places.push([
          a.x + (dx * m - side * dy * h) / d,
          a.y + (dy * m + side * dx * h) / d,
        ]);
    }
  });
  let best: Place | null = null;
  for (const p of places) {
    const reached = whole.every(
      (r) => dist2(p[0], p[1], r.x, r.y) <= (r.l + 1e-6) * (r.l + 1e-6),
    );
    if (reached && (!best || down * p[1] > down * best[1])) best = p;
  }
  return best;
}

/**
 * The place of rest, from the ropes alone: `common`, or, since ropes give a
 * little, one between them. Null only without a whole rope.
 */
export function restAt(ropes: Ropes, held: boolean): Place | null {
  const whole = ropes.filter((r) => r !== null);
  if (whole.length === 0) return null;
  const exact = common(whole, held);
  if (exact) return exact;
  let x = 0;
  let y = 0;
  for (const r of whole) {
    x += r.x / whole.length;
    y += r.y / whole.length;
  }
  for (let round = 0; round < 64; round++) {
    let mx = 0;
    let my = 0;
    for (const r of whole) {
      const dx = x - r.x;
      const dy = y - r.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= r.l) continue;
      mx -= (dx / d) * (d - r.l);
      my -= (dy / d) * (d - r.l);
    }
    x += mx / whole.length;
    y += my / whole.length;
  }
  return [x, y];
}

/** The acorn hanging still, before the first action. */
export function start(d: AcornData, gravity = GRAVITY): State {
  const ropes = [
    ...d.ropes.map(([x, y, l]) => ({ x, y, l })),
    ...d.rings.map(() => null),
  ];
  const [x, y] = restAt(ropes, false) as Place;
  return {
    x,
    y,
    px: x,
    py: y,
    gravity,
    ropes,
    held: false,
    rings: d.rings.map(() => true),
    bubbles: d.bubbles.map(() => true),
    gems: d.gems.map(() => true),
    fan: -1,
    blow: 0,
    calm: 0,
    out: "rest",
    wait: 0,
    ticks: 0,
  };
}

export const copy = (s: State): State => ({
  ...s,
  ropes: [...s.ropes],
  rings: [...s.rings],
  bubbles: [...s.bubbles],
  gems: [...s.gems],
});

/** A rest is these flags alone: its place follows from them. */
export const keyOf = (s: State): string =>
  [s.ropes.map((r) => r !== null), [s.held], s.rings, s.bubbles, s.gems]
    .map((flags) => flags.map(Number).join(""))
    .join("|");

/** Where a fan stands, and which way it blows. */
export function fanAt([y, side]: AcornData["fans"][number]) {
  return side === "left" ? { x: 0, y, dir: 1 } : { x: WIDTH, y, dir: -1 };
}

/** Whether a fan's puff reaches the acorn where it is. */
export function inLane(d: AcornData, s: State, fan: number): boolean {
  const { x, y, dir } = fanAt(d.fans[fan]);
  const along = (s.x - x) * dir;
  return Math.abs(s.y - y) < 34 && along > 0 && along < 220;
}

/** One tick. Nothing moves at rest or after the end. */
export function step(d: AcornData, s: State): void {
  if (s.out !== "move") return;
  const tied = s.ropes.some((r) => r !== null);
  let vx = s.x - s.px;
  let vy = s.y - s.py;
  // Air takes a little of the speed, the pin's friction a fixed bit: so a
  // swing dies away without creeping.
  const v = Math.sqrt(vx * vx + vy * vy);
  const keep =
    (s.held ? 0.97 : tied ? 0.997 : 0.9998) *
    (tied && v > 0 ? Math.max(0, 1 - 0.002 / v) : 1);
  vx *= keep;
  vy *= keep;
  s.px = s.x;
  s.py = s.y;
  let ax = 0;
  const ay = s.held ? -0.35 * s.gravity : s.gravity;
  if (s.blow > 0) {
    // The puff swells and dies away.
    const on = PUFF - s.blow;
    const force = on < 12 ? on / 12 : s.blow < 20 ? s.blow / 20 : 1;
    s.blow--;
    if (inLane(d, s, s.fan)) ax = fanAt(d.fans[s.fan]).dir * 3600 * force;
  }
  s.x += vx + ax * H * H;
  s.y += vy + ay * H * H;
  // A rope is a stiff spring that only pulls, with its own damping.
  for (const r of s.ropes) {
    if (!r) continue;
    const dx = s.x - r.x;
    const dy = s.y - r.y;
    const far = Math.sqrt(dx * dx + dy * dy);
    if (far <= r.l) continue;
    const nx = dx / far;
    const ny = dy / far;
    const away = (s.x - s.px) * nx + (s.y - s.py) * ny;
    const pull = (far - r.l) * 0.22 + (away > 0 ? away * 0.22 : away * 0.1);
    s.x -= nx * pull;
    s.y -= ny * pull;
  }
  s.ticks++;
  s.wait++;
  touch(d, s);
  if (
    dist2(d.basket[0], d.basket[1], s.x, s.y) < BASKET_REACH * BASKET_REACH &&
    !s.gems.includes(true)
  )
    s.out = "solved";
  else if (
    s.y > HEIGHT + OUTSIDE ||
    s.y < -OUTSIDE ||
    s.x < -OUTSIDE ||
    s.x > WIDTH + OUTSIDE
  )
    s.out = "lost";
  else {
    const still = dist2(s.x, s.y, s.px, s.py) < 0.0004 && s.blow === 0;
    s.calm = still ? s.calm + 1 : 0;
    if (s.calm > 40 || s.wait >= MAX_SWING) sleep(s);
  }
}

/** Takes the gems and bubbles the acorn touches; rings it is in catch it. */
function touch(d: AcornData, s: State): void {
  d.gems.forEach(([x, y], i) => {
    if (dist2(x, y, s.x, s.y) < GEM_REACH * GEM_REACH) s.gems[i] = false;
  });
  d.rings.forEach(([x, y, r], i) => {
    if (!s.rings[i] || dist2(x, y, s.x, s.y) >= r * r) return;
    s.rings[i] = false;
    s.ropes[d.ropes.length + i] = { x, y, l: r };
  });
  d.bubbles.forEach(([x, y], i) => {
    if (!s.bubbles[i] || s.held) return;
    if (dist2(x, y, s.x, s.y) >= BUBBLE_REACH * BUBBLE_REACH) return;
    s.bubbles[i] = false;
    s.held = true;
  });
}

/**
 * Puts the acorn on its exact place of rest, so that states with the same
 * flags differ in `wait` and `ticks` only. Without a rope it flies on.
 */
function sleep(s: State): void {
  const at = restAt(s.ropes, s.held);
  if (!at) return;
  [s.x, s.y] = at;
  [s.px, s.py] = at;
  s.fan = -1;
  s.calm = 0;
  s.out = "rest";
}

/** Lets the acorn move until it hangs still or the end is reached. */
export function settle(d: AcornData, s: State): void {
  while (s.out === "move") step(d, s);
}

/** `c` and a rope's slot, `p` for the bubble, `f` and a fan. */
export const ACTION = /^(?:c[0-6]|p|f[01])$/;

/** An action, at any moment. False, and nothing changes: not possible now. */
export function apply(d: AcornData, s: State, action: string): boolean {
  if ((s.out !== "rest" && s.out !== "move") || !ACTION.test(action))
    return false;
  const i = Number(action.slice(1));
  if (action === "p") {
    if (!s.held) return false;
    s.held = false;
  } else if (action.startsWith("c")) {
    if (!s.ropes[i]) return false;
    s.ropes[i] = null;
  } else {
    if (s.blow > 0 || i >= d.fans.length) return false;
    s.fan = i;
    s.blow = PUFF;
  }
  s.out = "move";
  s.calm = 0;
  s.wait = 0;
  return true;
}

/** Every action `apply` takes now, a fan the acorn is not in front of too. */
export function actions(d: AcornData, s: State): string[] {
  if (s.out !== "rest" && s.out !== "move") return [];
  return [
    ...s.ropes.flatMap((r, i) => (r ? [`c${i}`] : [])),
    ...(s.held ? ["p"] : []),
    ...(s.blow > 0 ? [] : d.fans.map((_, i) => `f${i}`)),
  ];
}

/** `stopped`: it hangs still, not in the basket. `refused`: no such run. */
export type Outcome = "solved" | "lost" | "stopped" | "refused";
/** `still`: of every move made, whether the acorn was at rest then. */
export type Replay = { outcome: Outcome; state: State; still: boolean[] };

const isMove = (m: unknown): m is Move =>
  Array.isArray(m) &&
  m.length === 2 &&
  Number.isInteger(m[0]) &&
  m[0] >= 0 &&
  typeof m[1] === "string" &&
  ACTION.test(m[1]);

/**
 * Plays a list of moves from the start. Never throws, always ends. A move
 * marked in `still` waits until the acorn hangs still, whatever its `wait`:
 * with the `still` of a first replay, its moves at rest stay at rest.
 */
export function replay(
  d: AcornData,
  moves: readonly Move[],
  options: { gravity?: number; still?: readonly boolean[] } = {},
): Replay {
  const state = start(d, options.gravity);
  const still: boolean[] = [];
  const end = (outcome: Outcome): Replay => ({ outcome, state, still });
  /** Up to `ticks` more; false when it stops before, or the cap is reached. */
  const go = (ticks: number): boolean => {
    for (let n = 0; n < ticks; n++) {
      if (state.out !== "move" || state.ticks >= MAX_TICKS) return false;
      step(d, state);
    }
    return true;
  };
  if (!Array.isArray(moves) || moves.length > MAX_MOVES || !moves.every(isMove))
    return end("refused");
  for (const [i, [wait, action]] of moves.entries()) {
    const waits = options.still?.[i];
    if (waits) go(MAX_TICKS);
    else if (!go(wait)) return end("refused");
    const rest = state.out === "rest";
    if ((waits && !rest) || !apply(d, state, action)) return end("refused");
    still.push(rest);
  }
  go(MAX_TICKS);
  // Still moving: over the cap.
  if (state.out === "move") return end("refused");
  return end(state.out === "rest" ? "stopped" : state.out);
}

/** `verify` after parsing: one replay. */
export function check(d: AcornData, moves: readonly Move[]): VerifyResult {
  const { outcome } = replay(d, moves);
  return outcome === "solved" ? { ok: true } : { ok: false, reason: outcome };
}

const inRange = (n: unknown, min: number, max: number): n is number =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
const isPlace = (p: unknown, size = 2): p is number[] =>
  Array.isArray(p) &&
  p.length === size &&
  inRange(p[0], 0, WIDTH) &&
  inRange(p[1], 0, HEIGHT);
/** A place, then a length or a radius. */
const isCircle = (c: unknown) => isPlace(c, 3) && inRange(c[2], 1, MAX_LENGTH);
const isFan = (f: unknown) =>
  Array.isArray(f) &&
  f.length === 2 &&
  inRange(f[0], 0, HEIGHT) &&
  (f[1] === "left" || f[1] === "right");

/** The lists of a level: the fewest and the most in each, and its shape. */
const LISTS = [
  ["ropes", 1, 4, isCircle],
  ["rings", 0, 3, isCircle],
  ["bubbles", 0, 2, isPlace],
  ["fans", 0, 2, isFan],
  ["gems", 0, 3, isPlace],
] as const;

/**
 * What is wrong with a level's data, or null. It does not play the solution:
 * it runs at every submission, and levels:check has `verify` do that.
 */
export function levelProblem(data: unknown): string | null {
  const raw = (data ?? {}) as Partial<Record<keyof AcornData, unknown>>;
  for (const [name, min, max, fits] of LISTS) {
    const list = raw[name];
    if (!Array.isArray(list) || !inRange(list.length, min, max))
      return `${name}: needs ${min} to ${max}`;
    if (!list.every((item) => fits(item)))
      return `${name}: whole numbers on the board, in the right shape`;
  }
  if (!isPlace(raw.basket)) return "basket: a place on the board";
  const d = data as AcornData;
  const s = start(d);
  if (!common(s.ropes, false)) return "ropes: no place that all of them reach";
  if (s.x < 0 || s.x > WIDTH || s.y < 0 || s.y > HEIGHT)
    return "ropes: the acorn hangs outside the board";
  if (d.rings.some(([x, y, r]) => dist2(x, y, s.x, s.y) <= r * r))
    return "rings: the acorn starts inside one";
  const fans = d.fans.map(fanAt).map(({ x, y }): Place => [x, y]);
  if (
    [...d.bubbles, ...d.gems, ...fans].some(
      ([x, y]) => dist2(x, y, s.x, s.y) < APART * APART,
    )
  )
    return `the acorn starts less than ${APART} from a bubble, gem or fan`;
  const { solution } = raw;
  const slots = [
    "p",
    ...s.ropes.map((_, i) => `c${i}`),
    ...d.fans.map((_, i) => `f${i}`),
  ];
  if (
    !Array.isArray(solution) ||
    !inRange(solution.length, 1, MAX_MOVES) ||
    !solution.every(
      (m) => isMove(m) && m[0] <= MAX_TICKS && slots.includes(m[1]),
    )
  )
    return `solution: 1 to ${MAX_MOVES} moves [wait, action] of this level`;
  return null;
}
