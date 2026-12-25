import {
  type AcornData,
  actions,
  apply,
  copy,
  fanAt,
  MAX_MOVES,
  MAX_TICKS,
  type Move,
  type Place,
  replay,
  type State,
  settle,
  start,
  step,
} from "../../../core/types/acorn-sim.ts";
import {
  type Advice,
  advice,
  type Mark,
} from "../../../core/types/acorn-solve.ts";
import {
  type Chain,
  cutChain,
  FALL,
  follow,
  hang,
  isWhole,
  middleOf,
  moving,
} from "./chain.ts";

// The pure part of the "acorn" board: one play from the start to the basket,
// what a finger touches, and all that the board shows of it, tick by tick. The
// movement is the core's own, so the view and verify agree. No DOM, no i18n.

export type { AcornData, Move, Place, State };

/** Ticks of the rules in a millisecond: 1.2 times their own clock. */
export const SPEED = 0.144;

// ---- The play. ----

/**
 * One play. `tick`, `use` and `back` change it in place: 144 ticks a second
 * leave no garbage. `state` is another object after `back`, so read it from
 * the play each time. A new play (Reset) is `newPlay`.
 */
export type Play = {
  readonly data: AcornData;
  state: State;
  /**
   * What `verify` takes. Each wait is `state.wait` just before the action:
   * the core counts it, and stops counting while the acorn hangs still.
   */
  readonly moves: Move[];
  /** Every rest at which an action was taken, and how many moves came before. */
  readonly rests: { state: State; moves: number }[];
};

export const newPlay = (data: AcornData): Play => ({
  data,
  state: start(data),
  moves: [],
  rests: [],
});

/**
 * Back to the last rest at which an action was taken. Its state brings its
 * ticks back too, so what was undone does not count. False: at the start.
 */
export function back(play: Play): boolean {
  const rest = play.rests.pop();
  if (!rest) return false;
  play.state = rest.state;
  play.moves.length = rest.moves;
  return true;
}

/**
 * An action, at this very moment. "refused": not possible now, nothing
 * changes. "over": it would be the 31st, so the play went `back` instead.
 */
export function use(play: Play, action: string): "done" | "refused" | "over" {
  const { data, state, moves, rests } = play;
  if (!actions(data, state).includes(action)) return "refused";
  if (moves.length >= MAX_MOVES) {
    back(play);
    return "over";
  }
  if (state.out === "rest")
    rests.push({ state: copy(state), moves: moves.length });
  moves.push([state.wait, action]);
  apply(data, state, action);
  return "done";
}

/**
 * What a tick can bring. "open": the last gem is taken. "rest": it hangs
 * still, moved a little onto its exact place. "over": no win within the core's
 * 20,000 ticks, the play went `back`.
 */
export type News =
  "caught" | "lifted" | "gem" | "open" | "rest" | "solved" | "lost" | "over";
const NOTHING: readonly News[] = [];

const count = (flags: readonly boolean[]) => {
  let n = 0;
  for (const flag of flags) if (flag) n++;
  return n;
};

/** One tick, and what it brought: mostly nothing. */
export function tick(play: Play): readonly News[] {
  const { data, state } = play;
  if (state.out !== "move") return NOTHING;
  // Where `replay` gives up.
  if (state.ticks >= MAX_TICKS) {
    back(play);
    return ["over"];
  }
  const { held } = state;
  const rings = count(state.rings);
  const gems = count(state.gems);
  step(data, state);
  const left = count(state.gems);
  const caught = count(state.rings) < rings;
  const lifted = state.held && !held;
  if (!caught && !lifted && left === gems && state.out === "move")
    return NOTHING;
  const news: News[] = [];
  if (caught) news.push("caught");
  if (lifted) news.push("lifted");
  if (left < gems) news.push(left > 0 ? "gem" : "open");
  if (state.out !== "move") news.push(state.out);
  return news;
}

// ---- The actions possible now. ----

/**
 * All actions a level can ever offer, from left to right by the pin or the
 * fan, which never move, and the bubble last.
 */
export function orderOf(d: AcornData): string[] {
  const places = [
    ...[...d.ropes, ...d.rings].map(([x], i) => ({ action: `c${i}`, x })),
    ...d.fans.map((fan, i) => ({ action: `f${i}`, x: fanAt(fan).x })),
  ];
  return [...places.sort((a, b) => a.x - b.x).map((p) => p.action), "p"];
}

/**
 * For the arrow keys: the next action possible now, `by` places on from the
 * chosen one and round the end. The order stays while things move, so a chosen
 * action that is gone still has its place. Null: none is possible.
 */
export function choose(
  play: Play,
  chosen: string | null,
  by: 1 | -1,
): string | null {
  const possible = actions(play.data, play.state);
  const order = orderOf(play.data).filter(
    (a) => a === chosen || possible.includes(a),
  );
  const from = chosen === null ? -1 : order.indexOf(chosen);
  const first = from < 0 ? (by > 0 ? 0 : order.length - 1) : from + by;
  const next = order[(first + order.length) % order.length];
  return next !== undefined && possible.includes(next) ? next : null;
}

// ---- What a finger touches: on the ropes as drawn, so slack ones too. ----

/** `at`: the point of the rope's chain where it is cut, for `cutChain`. */
export type Hit = { action: string; at?: number };

const BUBBLE_NEAR = 28;
const ROPE_NEAR = 20;
const FAN_NEAR = { x: 54, y: 34 };

/** The nearest whole rope less than 20 from a point. */
export function ropeAt(chains: readonly Chain[], [x, y]: Place): Hit | null {
  let hit: Hit | null = null;
  let nearest = ROPE_NEAR;
  for (const c of chains) {
    if (!isWhole(c)) continue;
    for (let i = 1; i < c.points.length; i++) {
      const a = c.points[i - 1];
      const b = c.points[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const along =
        ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1);
      const t = Math.max(0, Math.min(1, along));
      const far = Math.hypot(a.x + t * dx - x, a.y + t * dy - y);
      if (far >= nearest) continue;
      nearest = far;
      hit = { action: `c${c.slot}`, at: t < 0.5 ? i - 1 : i };
    }
  }
  return hit;
}

/**
 * What a press at a point is for: the bubble around the acorn (drawn at
 * `acorn`), else a rope, else a fan. Null: nothing there, or the play is over.
 */
export function hitAt(
  play: Play,
  chains: readonly Chain[],
  acorn: Place,
  p: Place,
): Hit | null {
  const { data, state } = play;
  if (state.out !== "rest" && state.out !== "move") return null;
  const [x, y] = p;
  if (state.held && Math.hypot(x - acorn[0], y - acorn[1]) < BUBBLE_NEAR)
    return { action: "p" };
  const rope = ropeAt(chains, p);
  if (rope) return rope;
  const fan = data.fans
    .map(fanAt)
    .findIndex(
      (f) => Math.abs(x - f.x) < FAN_NEAR.x && Math.abs(y - f.y) < FAN_NEAR.y,
    );
  return fan < 0 ? null : { action: `f${fan}` };
}

/** On which side of the line from a to b a point is, and how far, in a way. */
const sideOf = (
  [ax, ay]: Place,
  [bx, by]: Place,
  p: { x: number; y: number },
) => (bx - ax) * (p.y - ay) - (by - ay) * (p.x - ax);

/** Every whole rope that a stroke from one point to the next crosses. */
export function crossed(
  chains: readonly Chain[],
  from: Place,
  to: Place,
): Hit[] {
  const hits: Hit[] = [];
  for (const c of chains) {
    if (!isWhole(c)) continue;
    for (let i = 1; i < c.points.length; i++) {
      const a = c.points[i - 1];
      const b = c.points[i];
      // A point right on the other line counts to one side of it: so nothing
      // slips through where two pieces of a rope, or of a stroke, meet.
      const sa = sideOf(from, to, a);
      const sb = sideOf(from, to, b);
      if (sa > 0 === sb > 0) continue;
      const side = (p: Place) =>
        sideOf([a.x, a.y], [b.x, b.y], { x: p[0], y: p[1] });
      if (side(from) > 0 === side(to) > 0) continue;
      const nearA = Math.abs(sa) < Math.abs(sb);
      hits.push({ action: `c${c.slot}`, at: nearA ? i - 1 : i });
      break;
    }
  }
  return hits;
}

// ---- How the acorn hangs. ----

/**
 * Its tilt in radians, clockwise: along the pull of the taut ropes, upright in
 * a bubble. Null: no rope pulls, it turns freely.
 */
export function tilt(state: State): number | null {
  if (state.held) return 0;
  let x = 0;
  let y = 0;
  for (const r of state.ropes) {
    if (!r) continue;
    const dx = r.x - state.x;
    const dy = r.y - state.y;
    const far = Math.hypot(dx, dy);
    if (far <= r.l - 0.4) continue;
    x += dx / far;
    y += dy / far;
  }
  return x === 0 && y === 0 ? null : Math.atan2(x, -y);
}

/** The moves of a submission, or none. */
export const movesOf = (submission: unknown): readonly Move[] =>
  (submission as { moves?: readonly Move[] } | null)?.moves ?? [];

// ---- The acorn as drawn: the rules' place, and a tilt of its own. ----

export type Acorn = {
  x: number;
  y: number;
  /** Its tilt in radians, clockwise. */
  a: number;
  /** The same one tick ago. */
  ox: number;
  oy: number;
  oa: number;
  spin: number;
  /** How far off the rules' place it was when they put it at rest. */
  dx: number;
  dy: number;
  /** Ticks left to ease that away. */
  ease: number;
  /** In the basket: its speed, and how often it has touched the bottom. */
  vx: number;
  vy: number;
  hits: number;
};

/** Ticks in which the acorn moves onto its exact place of rest. */
const EASE = 14;
/** The tilt follows the pull with a little swing; free, it turns on. */
const PULL = 0.03;
const TIED = 0.88;
const FREE = 0.999;
/** Less tilt than this, in radians, is not seen. */
const LEVEL = 0.0002;
/** Lying in the basket: how far over its middle, and how it leans. */
const LIES = 9;
const LEANS = 0.12;

/** From one angle to another the short way round. */
const turnTo = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

const acornAt = (x: number, y: number, a: number): Acorn => ({
  x,
  y,
  a,
  ox: x,
  oy: y,
  oa: a,
  spin: 0,
  dx: 0,
  dy: 0,
  ease: 0,
  vx: 0,
  vy: 0,
  hits: 0,
});

/** After a tick of the rules. `rested`: it put the acorn at rest. */
function swing(c: Acorn, state: State, rested: boolean): void {
  if (rested) {
    c.dx = c.x - state.x;
    c.dy = c.y - state.y;
    c.ease = EASE;
  } else if (c.ease > 0) c.ease--;
  const t = c.ease / EASE;
  const off = t * t * (3 - 2 * t);
  c.x = state.x + c.dx * off;
  c.y = state.y + c.dy * off;
  const to = tilt(state);
  if (to === null) c.spin *= FREE;
  else {
    const left = turnTo(c.a, to);
    c.spin = (c.spin + left * PULL) * TIED;
    if (Math.abs(left) < LEVEL && Math.abs(c.spin) < LEVEL) c.spin = 0;
  }
  c.a += c.spin;
}

/** One tick in the basket: down to the bottom, one small bounce, and it lies. */
function land(c: Acorn, [x, y]: Place): void {
  const floor = y - LIES;
  c.vx = (c.vx + (x - c.x) * 0.012) * 0.86;
  c.x += c.vx;
  if (Math.abs(x - c.x) < 0.03 && Math.abs(c.vx) < 0.03) c.x = x;
  if (c.hits < 2 && c.y <= floor) {
    c.vy += FALL * 0.7;
    c.y = Math.min(floor, c.y + c.vy);
    if (c.y === floor) {
      c.hits = c.hits === 0 && c.vy > 0.6 ? 1 : 2;
      c.vy = c.hits === 1 ? -0.28 * c.vy : 0;
    }
  } else {
    // It came in from the side, lower than it is to lie.
    c.hits = 2;
    c.y = c.y - floor < 0.03 ? floor : c.y + (floor - c.y) * 0.2;
  }
  const left = turnTo(c.a, LEANS);
  c.a += Math.abs(left) < LEVEL ? left : left * 0.05;
}

const isStill = (c: Acorn) =>
  c.x === c.ox && c.y === c.oy && c.a === c.oa && c.ease === 0;

// ---- The board: a play and all that is drawn of it. ----

/** A stored solution being played: the next move, and how long it has stood. */
type Film = { readonly moves: readonly Move[]; next: number; stood: number };

/** `to`: how many rests are left on the play's stack after going back. */
export type Answer =
  Exclude<Advice, { kind: "back" }> | { kind: "back"; to: number };

export type Board = {
  play: Play;
  chains: Chain[];
  acorn: Acorn;
  /** "lost": out of the board. "won": it lands and lies. */
  phase: "play" | "lost" | "won";
  /** Ticks since the board was made: the clock of the small movements. */
  clock: number;
  /** Ticks until a loss is shown; the ropes still fall. */
  left: number;
  /** Where it has been since it last hung still, every few ticks. */
  trail: Place[];
  /** The way of the last fall, until the next action. */
  ghost: readonly Place[];
  /** What a hint has marked; `bubble`: to pop, once the acorn is in it. */
  mark: { action: string; at: Mark | null; bubble: number } | null;
  search: Generator<undefined, Answer, void> | null;
  /**
   * The last hint asked for, which makes the next one free. "owed": no answer
   * came, since an action ended its search. "given": there was one, and no
   * action since.
   */
  hint: "none" | "owed" | "given";
  film: Film | null;
  /** Where the film presses, for so many more ticks. */
  press: { x: number; y: number; left: number };
};

/** Ticks from the fall until the loss is shown. */
export const AWAY = 60;
/** Ticks between two points of the trail, and the most of them that show. */
const TRAIL_STEP = 5;
const TRAIL_MOST = 160;
/** Ticks after which a marked moment is over: the hint's own margin. */
const LATE = 12;
/** The film: ticks at a rest before a move, of a press before and after the
 * move, and at the end (1.6 s). */
const STAND = 86;
const PRESS = 22;
const PRESSED = 10;
const AGAIN = 230;

/** A board at the start; with `film` it plays these moves, over and over. */
export function newBoard(
  data: AcornData,
  film: readonly Move[] | null = null,
): Board {
  const play = newPlay(data);
  return {
    play,
    ...shown(play.state),
    clock: 0,
    ghost: [],
    search: null,
    hint: "none",
    film: film && { moves: film, next: 0, stood: 0 },
    press: { x: 0, y: 0, left: 0 },
  };
}

/** What is drawn of a state at rest. */
const shown = (state: State) => ({
  chains: hang(state),
  acorn: acornAt(state.x, state.y, tilt(state) ?? 0),
  phase: "play" as const,
  left: 0,
  trail: [] as Place[],
  mark: null,
});

/** A level opened as solved: the acorn lies in the basket. */
export function solvedBoard(data: AcornData, moves: readonly Move[]): Board {
  const board = newBoard(data);
  const { state } = replay(data, moves);
  const [x, y] = [data.basket[0], data.basket[1] - LIES];
  board.play.state = state;
  board.acorn = { ...acornAt(x, y, LEANS), hits: 2 };
  board.chains = hang({ ...state, x, y });
  board.phase = "won";
  return board;
}

/** From the start again, with the dots of the last fall still there. */
export const restart = (b: Board): Board => ({
  ...newBoard(b.play.data),
  ghost: b.ghost,
});

/** Lost, and the fall has been seen: only Play again or Undo go on. */
export const isOver = (b: Board) => b.phase === "lost" && b.left === 0;

/** The player can act, or take a fall back. */
export const isOpen = (b: Board) => b.phase !== "won" && !b.film;

/** An action of the player ends a hint: its search or its mark. */
function endHint(b: Board): void {
  if (b.search) b.hint = "owed";
  else if (b.hint === "given") b.hint = "none";
  b.search = null;
  b.mark = null;
}

/** An action at this very moment, as `use`; the ropes follow. */
export function act(b: Board, { action, at }: Hit): ReturnType<typeof use> {
  if (b.phase !== "play") return "refused";
  const atRest = b.play.state.out === "rest";
  const result = use(b.play, action);
  if (result === "refused") return result;
  endHint(b);
  b.ghost = [];
  if (result === "over") Object.assign(b, shown(b.play.state));
  else {
    if (atRest) b.trail = [];
    if (action[0] === "c") cutChain(b.chains, Number(action.slice(1)), at);
  }
  return result;
}

/** Back to the last rest, at any moment. False: at the start. */
export function undo(b: Board): boolean {
  if (!isOpen(b) || !back(b.play)) return false;
  // Of a fall the dots stay, they help with the next try, and so does a hint
  // whose moment has passed: the next one is still free.
  if (b.phase !== "lost") {
    endHint(b);
    b.ghost = [];
  }
  Object.assign(b, shown(b.play.state));
  return true;
}

/** Where an action takes place: a rope's middle, the bubble or the fan. */
export function placeOf(b: Board, action: string): Place | null {
  const i = Number(action.slice(1));
  if (action === "p") return [b.acorn.x, b.acorn.y];
  if (action[0] === "f") {
    const { x, y, dir } = fanAt(b.play.data.fans[i]);
    return [x + dir * 26, y];
  }
  const chain = b.chains.find((c) => c.slot === i && isWhole(c));
  if (!chain) return null;
  const { x, y } = middleOf(chain);
  return [x, y];
}

/** One tick of the film: it presses a little before each of its moves. */
function direct(b: Board, film: Film): void {
  if (b.press.left > 0) b.press.left--;
  if (b.phase === "won") {
    if (isStill(b.acorn) && ++film.stood > AGAIN)
      Object.assign(b, newBoard(b.play.data, film.moves));
    return;
  }
  const { state } = b.play;
  const move = film.moves[film.next];
  if (!move) return;
  const [wait, action] = move;
  const due = state.out === "rest" ? STAND - film.stood++ : wait - state.wait;
  if (due > PRESS) return;
  const [x, y] = placeOf(b, action) ?? [b.press.x, b.press.y];
  b.press = { x, y, left: PRESSED };
  if (due > 0) return;
  act(b, { action });
  film.next++;
  film.stood = 0;
}

/** `tick`'s news; "end": a loss is to be shown; "missed": a marked moment. */
export type Event = News | "end" | "missed";

/** One tick of the whole board. */
export function advance(b: Board): readonly Event[] {
  if (b.film) direct(b, b.film);
  const { play, acorn } = b;
  const { state, data } = play;
  b.clock++;
  acorn.ox = acorn.x;
  acorn.oy = acorn.y;
  acorn.oa = acorn.a;
  let news: readonly Event[] = NOTHING;
  if (b.phase === "won") {
    land(acorn, data.basket);
    if (state.blow > 0) state.blow--;
  } else if (b.phase === "lost") {
    if (b.left > 0 && --b.left === 0) news = ["end"];
  } else {
    news = tick(play);
    if (news.includes("over")) {
      Object.assign(b, shown(play.state));
      return news;
    }
    swing(acorn, state, news.includes("rest"));
    if (state.out !== "rest" && state.ticks % TRAIL_STEP === 0)
      b.trail.push([state.x, state.y]);
    if (state.out === "solved") {
      b.phase = "won";
      acorn.vx = acorn.x - acorn.ox;
      acorn.vy = acorn.y - acorn.oy;
    } else if (state.out === "lost") {
      b.phase = "lost";
      b.left = AWAY;
      b.ghost = b.trail.slice(-TRAIL_MOST);
    }
    if (b.mark?.at && state.ticks > b.mark.at.tick + LATE) {
      b.mark = null;
      news = [...news, "missed"];
    }
  }
  follow(b.chains, state, acorn.x, acorn.y);
  return news;
}

/** Whether anything moves or is looked for: if not, the loop may sleep. */
export const isAwake = (b: Board): boolean =>
  b.film !== null ||
  b.search !== null ||
  b.left > 0 ||
  (b.phase === "play" && b.play.state.out === "move") ||
  !isStill(b.acorn) ||
  moving(b.chains);

// ---- The hint. ----

/** What to do now; when nothing leads on, the last rest from which it does. */
function* answerOf({
  data,
  state,
  rests,
}: Play): Generator<undefined, Answer, void> {
  const here = yield* advice(data, state);
  if (here.kind !== "back") return here;
  for (let to = rests.length - 1; to > 0; to--) {
    const there = yield* advice(data, rests[to].state);
    if (there.kind !== "back") return { kind: "back", to };
  }
  return { kind: "back", to: 0 };
}

/**
 * The Hint button. False: the mark of the last one still stands, or its search
 * is on. Else the search begins, and the board's time stands until `think` has
 * the answer. After a loss it looks from the last rest.
 */
export function ask(b: Board): boolean {
  if (!isOpen(b) || b.search || b.mark) return false;
  if (b.phase === "lost") undo(b);
  b.hint = "owed";
  b.search = answerOf(b.play);
  return true;
}

/** The bubble that the acorn is on its way to, for a hint to pop it; or -1. */
function bubbleOf({ data, state }: Play, action: string): number {
  if (action !== "p" || state.held) return -1;
  const s = copy(state);
  while (s.out === "move" && !s.held) step(data, s);
  return s.held ? s.bubbles.findIndex((b, i) => b !== state.bubbles[i]) : -1;
}

/** Goes on with the search for so many ms; null: not done yet. */
export function think(b: Board, ms: number): Answer | null {
  const end = performance.now() + ms;
  while (b.search) {
    const { done, value } = b.search.next();
    if (done) {
      b.search = null;
      b.hint = "given";
      if (value.kind === "act")
        b.mark = { ...value, bubble: bubbleOf(b.play, value.action) };
      if (value.kind === "back") {
        while (b.play.rests.length > value.to) back(b.play);
        b.ghost = [];
        Object.assign(b, shown(b.play.state));
      }
      return value;
    }
    if (performance.now() >= end) return null;
  }
  return null;
}

/**
 * Whether the next hint is free: the last one was not used up, or the acorn
 * falls into the basket by itself.
 */
export function isHintFree(b: Board): boolean {
  if (!isOpen(b)) return false;
  if (b.hint !== "none") return true;
  const end = copy(b.play.state);
  settle(b.play.data, end);
  return end.out === "solved";
}
