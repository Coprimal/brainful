import { GRAVITY, type State } from "../../../core/types/acorn-sim.ts";

// The ropes of the "acorn" board, for the eye only: a chain of points between
// the pin and the acorn. The rules never read them. Pure numbers, no DOM: the
// view keeps the list, `follow`s it once a tick and draws `pathOf` each frame.
// Chains are changed in place, since that happens 144 times a second.

type Link = {
  x: number;
  y: number;
  /** What its speed is measured from. */
  px: number;
  py: number;
  /** Where it was drawn one tick ago. */
  ox: number;
  oy: number;
};
export type Chain = {
  /** Of the rope in the core's state; the two halves of a cut one keep it. */
  readonly slot: number;
  /** Its pin. */
  readonly x: number;
  readonly y: number;
  /** From the pin to the acorn. */
  points: Link[];
  length: number;
  /** Fastened to the pin, to the acorn: a whole rope is both. */
  top: boolean;
  bottom: boolean;
  /** Ticks since a ring threw it, GROW once it is all there. */
  grown: number;
  /** Ticks since it was cut; 0: whole. */
  fade: number;
  /** Ticks in a row in which no point has moved visibly. */
  calm: number;
};

/** The fall of a point in one tick, as the acorn's. */
export const FALL = GRAVITY / (120 * 120);
const ROUNDS = 24;
/** Ticks in which a caught rope grows out of its ring. */
const GROW = 9;
/** Ticks until the halves of a cut rope are gone. */
const GONE = 80;
/** Most ticks a new chain gets at once to hang still. */
const SETTLE = 240;
/** A point that moves less in a tick stays where it is on the screen. */
const VISIBLE = 0.01;
/** A swinging chain stands for a moment at each turn, so one tick is not enough. */
const CALM = 20;

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export const isWhole = (c: Chain) => c.fade === 0;

/** A rope from its pin to the acorn at x, y; a slack one sags. */
function chain(state: State, slot: number, x: number, y: number): Chain | null {
  const rope = state.ropes[slot];
  if (!rope) return null;
  const n = Math.max(6, Math.min(26, Math.round(rope.l / 9)));
  const d = Math.hypot(x - rope.x, y - rope.y);
  const sag = Math.sqrt(Math.max(0, rope.l * rope.l - d * d)) / 2;
  const points = Array.from({ length: n + 1 }, (_, i): Link => {
    const t = i / n;
    const px = lerp(rope.x, x, t);
    const py = lerp(rope.y, y, t) + sag * 4 * t * (1 - t);
    return { x: px, y: py, px, py, ox: px, oy: py };
  });
  return {
    slot,
    x: rope.x,
    y: rope.y,
    points,
    length: rope.l,
    top: true,
    bottom: true,
    grown: GROW,
    fade: 0,
    calm: 0,
  };
}

/** The chains of a board just shown (start, undo, reset), already hanging. */
export function hang(state: State): Chain[] {
  const { x, y } = state;
  const chains = state.ropes.flatMap(
    (_, slot) => chain(state, slot, x, y) ?? [],
  );
  for (const c of chains)
    for (let n = 0; n < SETTLE && c.calm <= CALM; n++) stepChain(c, x, y);
  return chains;
}

/** Puts the fastened ends where they belong. */
function pin(c: Chain, x: number, y: number): void {
  if (c.top) {
    c.points[0].x = c.x;
    c.points[0].y = c.y;
  }
  if (c.bottom) {
    const last = c.points[c.points.length - 1];
    last.x = x;
    last.y = y;
  }
}

/** One tick of one chain, with the acorn drawn at x, y. */
function stepChain(c: Chain, x: number, y: number): void {
  const { points } = c;
  const n = points.length - 1;
  if (c.grown < GROW) c.grown++;
  if (c.fade > 0) c.fade++;
  for (const p of points) {
    p.ox = p.x;
    p.oy = p.y;
    const vx = (p.x - p.px) * 0.992;
    const vy = (p.y - p.py) * 0.992;
    p.px = p.x;
    p.py = p.y;
    p.x += vx;
    p.y += vy + FALL;
  }
  pin(c, x, y);
  // Every piece gets its length; a stretched rope has longer ones.
  const tied = c.top && c.bottom;
  const far = Math.hypot(x - c.x, y - c.y);
  const piece = (tied ? Math.max(c.length, far) : c.length) / n;
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 0; i < n; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const f = (d - piece) / d / 2;
      a.x += dx * f;
      a.y += dy * f;
      b.x -= dx * f;
      b.y -= dy * f;
    }
    pin(c, x, y);
  }
  // A rope that carries the acorn is straight: its points are drawn onto the
  // line, not snapped, and less so the more slack it has.
  const slack = c.length - far;
  if (tied && slack < 6) {
    const f = slack <= 0 ? 0.3 : 0.3 * (1 - slack / 6);
    for (let i = 1; i < n; i++) {
      const p = points[i];
      const mx = (lerp(c.x, x, i / n) - p.x) * f;
      const my = (lerp(c.y, y, i / n) - p.y) * f;
      p.x += mx;
      p.y += my;
      p.px += mx * 0.6;
      p.py += my * 0.6;
    }
  }
  const still = points.every(
    (p) => Math.abs(p.x - p.ox) < VISIBLE && Math.abs(p.y - p.oy) < VISIBLE,
  );
  c.calm = still ? c.calm + 1 : 0;
}

/**
 * One tick of all chains, with the acorn drawn at x, y: a rope that a ring has
 * just thrown joins the list and grows, halves that have faded leave it.
 */
export function follow(
  chains: Chain[],
  state: State,
  x: number,
  y: number,
): void {
  for (let slot = 0; slot < state.ropes.length; slot++) {
    if (!state.ropes[slot]) continue;
    if (chains.some((c) => c.slot === slot && isWhole(c))) continue;
    const thrown = chain(state, slot, x, y);
    if (thrown) chains.push({ ...thrown, grown: 0 });
  }
  for (let i = chains.length - 1; i >= 0; i--) {
    stepChain(chains[i], x, y);
    if (chains[i].fade > GONE) chains.splice(i, 1);
  }
}

/** Whether any rope still moves, grows or fades: if not, the loop may sleep. */
export const moving = (chains: readonly Chain[]): boolean =>
  chains.some((c) => c.fade > 0 || c.grown < GROW || c.calm <= CALM);

/**
 * Splits a whole rope at one of its points (by the keyboard: a little above
 * its middle). The chain keeps the pin's half, the acorn's half joins the list.
 */
export function cutChain(chains: Chain[], slot: number, at?: number): void {
  const c = chains.find((one) => one.slot === slot && isWhole(one));
  if (!c) return;
  const { points, length } = c;
  const n = points.length - 1;
  const k = Math.max(1, Math.min(n - 1, at ?? Math.round(n * 0.45)));
  c.grown = GROW;
  c.fade = 1;
  chains.push({
    ...c,
    points: points.slice(k).map((p) => ({ ...p })),
    length: (length * (n - k)) / n,
    top: false,
  });
  c.points = points.slice(0, k + 1);
  c.length = (length * k) / n;
  c.bottom = false;
}

/**
 * The `d` of a chain's path, a share `k` of the way from the last tick but one
 * to the last. An end tied to the acorn is at x, y, where the acorn is drawn.
 */
export function pathOf(c: Chain, k: number, x: number, y: number): string {
  const { points } = c;
  const n = points.length - 1;
  const xAt = (i: number) =>
    i === n && c.bottom ? x : lerp(points[i].ox, points[i].x, k);
  const yAt = (i: number) =>
    i === n && c.bottom ? y : lerp(points[i].oy, points[i].y, k);
  const shown =
    c.grown < GROW ? Math.max(2, Math.ceil((n * (c.grown + k)) / GROW)) : n;
  let ax = xAt(0);
  let ay = yAt(0);
  let d = `M${ax.toFixed(2)} ${ay.toFixed(2)}`;
  // Curves from middle to middle, with the points as their handles.
  for (let i = 1; i <= shown; i++) {
    const bx = xAt(i);
    const by = yAt(i);
    if (i > 1)
      d += `Q${ax.toFixed(2)} ${ay.toFixed(2)} ${((ax + bx) / 2).toFixed(2)} ${((ay + by) / 2).toFixed(2)}`;
    ax = bx;
    ay = by;
  }
  return shown === n ? `${d}L${ax.toFixed(2)} ${ay.toFixed(2)}` : d;
}

/** The point at which `cutChain` splits a rope by default. */
export const middleOf = ({ points }: Chain): { x: number; y: number } =>
  points[Math.round((points.length - 1) * 0.45)];

/** The halves of a cut rope stay clear for 20 ticks, then fade. */
export const opacityOf = (c: Chain): number =>
  Math.max(0, Math.min(1, 1 - (c.fade - 20) / 60));
