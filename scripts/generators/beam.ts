// Makes levels of Light Beam: the way of the light is drawn first, bend by bend,
// with a piece on a pillar at each. Then every pillar is turned away. All
// settings are tried: they say how hard the level is and whether each pillar
// is needed.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { type BeamData, direct, seen } from "../../src/core/types/beam.ts";
import {
  BACK,
  bendOf,
  type Cell,
  type Go,
  isMirror,
  isSolved,
  LEVELS,
  litOf,
  MAX_PILLARS,
  type Piece,
  parseBoard,
  type Ray,
  SIDES,
  type Side,
  startOf,
  through,
  trace,
  WAY,
} from "../../src/core/types/beam-sim.ts";
import { shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { bestTurn, between, type Range } from "./room-kit.ts";

type Shape = {
  n: number;
  pillars: Range;
  crystals: number;
  /** Bends of the light on the way drawn. */
  bends: Range;
  /** Levels the light goes over. */
  levels: number;
  /** Pillars that the light comes back to. */
  back: Range;
  /** The most ways of the light that win. */
  routes: number;
  /** How often a level of a pillar gets a piece the light does not need. */
  spare: number;
  effort: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    n: 3,
    pillars: [2, 2],
    crystals: 1,
    bends: [2, 4],
    levels: 1,
    back: [0, 0],
    routes: 3,
    spare: 0.3,
    effort: [0, 9_999],
  },
  medium: {
    n: 4,
    pillars: [4, 4],
    crystals: 1,
    bends: [6, 9],
    levels: 2,
    back: [1, 2],
    routes: 2,
    spare: 0.6,
    effort: [600, 900],
  },
  hard: {
    n: 5,
    pillars: [5, 6],
    crystals: 2,
    bends: [8, 14],
    levels: LEVELS,
    back: [2, MAX_PILLARS],
    routes: 2,
    spare: 0.6,
    effort: [950, 9_999],
  },
};

/** How often the light goes to a pillar that it has met, when it can. */
const BACK_OFTEN = 0.6;

const PROMPTS = [
  "Turn the pillars until the light reaches the crystal.",
  "Turn the pillars until the light reaches both crystals.",
] as const;

const PIECES: readonly Piece[] = ["t", "T", "u", "U", "d"];

/** A pillar while it is built: how each piece lies once the light comes through. */
type Pillar = { x: number; y: number; pieces: Piece[]; dirs: number[] };

const isInside = (n: number, { x, y, z }: Cell) =>
  Math.min(x, y, z) >= 0 && Math.max(x, y) < n && z < LEVELS;

const onward = ({ x, y, z }: Cell, go: Go): Cell => {
  const [dx, dy, dz] = WAY[go];
  return { x: x + dx, y: y + dy, z: z + dz };
};

/** A level whose light gets to the crystals, or null. */
function draw(
  next: () => number,
  shape: Shape,
): { board: BeamData; setting: number[] } | null {
  const { n } = shape;
  const pick = <T>(list: readonly T[]): T =>
    list[between(next, [0, list.length - 1])] as T;
  const light = {
    side: pick(SIDES),
    at: between(next, [0, n - 1]),
    z: between(next, [0, LEVELS - 1]),
  };
  const most = between(next, shape.pillars);
  const pillars: Pillar[] = [];
  const pillarAt = ({ x, y }: Cell) =>
    pillars.find((p) => p.x === x && p.y === y);
  // Side by side they hide each other.
  const hasRoom = ({ x, y }: Cell) =>
    pillars.every((p) => Math.abs(p.x - x) + Math.abs(p.y - y) > 1);
  let go: Go = BACK[light.side];
  let cell: Cell = {
    x: go === "W" ? n - 1 : go === "E" ? 0 : light.at,
    y: go === "N" ? n - 1 : go === "S" ? 0 : light.at,
    z: light.z,
  };
  const way: Cell[] = [];
  const isLit = ({ x, y, z }: Cell) =>
    way.some((c) => c.x === x && c.y === y && c.z === z);
  for (let bends = between(next, shape.bends); ; bends--) {
    // Where it can be bent next, and where it has to be.
    const ahead: Cell[] = [];
    let hasPiece = false;
    for (let c = cell; isInside(n, c) && !hasPiece; c = onward(c, go)) {
      ahead.push(c);
      hasPiece = (pillarAt(c)?.pieces[c.z] ?? ".") !== ".";
    }
    if (bends <= 0) {
      way.push(...(hasPiece ? ahead.slice(0, -1) : ahead));
      break;
    }
    const old = ahead.filter((c) => {
      const pillar = pillarAt(c);
      // A piece put where the light went before would bend it there.
      return pillar && (pillar.pieces[c.z] !== "." || !isLit(c));
    });
    const fresh =
      pillars.length < most
        ? ahead.filter((c) => !pillarAt(c) && !isLit(c) && hasRoom(c))
        : [];
    const spots = old.length > 0 && next() < BACK_OFTEN ? old : fresh;
    if (spots.length === 0) return null;
    const spot = pick(spots);
    way.push(...ahead.slice(0, ahead.indexOf(spot) + 1));
    let pillar = pillarAt(spot);
    if (!pillar) {
      pillar = {
        x: spot.x,
        y: spot.y,
        pieces: [".", ".", "."],
        dirs: [0, 0, 0],
      };
      pillars.push(pillar);
    }
    const { pieces, dirs } = pillar;
    const piece = pieces[spot.z] as Piece;
    if (piece !== ".") {
      const on = through(piece, dirs[spot.z] as number, go);
      if (!on) return null;
      go = on;
    } else {
      const isLevel = go !== "A" && go !== "B";
      const on: Go = pick(
        (isLevel ? (["N", "E", "S", "W", "A", "B"] as const) : SIDES).filter(
          (to) => to !== go && to !== BACK[go] && isInside(n, onward(spot, to)),
        ),
      );
      const isFlat = isLevel && on !== "A" && on !== "B";
      const bend = isFlat ? "t" : on === "A" || go === "B" ? "u" : "d";
      const fits = [0, 1, 2, 3].filter((d) => through(bend, d, go) === on);
      dirs[spot.z] = pick(fits);
      const isGlass = bend !== "d" && next() < 0.5;
      pieces[spot.z] = isGlass ? (bend.toUpperCase() as Piece) : bend;
      go = on;
    }
    cell = onward(spot, go);
  }
  if (pillars.length !== most) return null;
  const isFree = (c: Cell) => !pillarAt(c);
  const last = way.map(isFree).lastIndexOf(false);
  // One crystal behind the last bend, another one anywhere before it.
  const ends = way.slice(last + 1);
  const others = way.slice(0, last).filter(isFree);
  if (ends.length === 0) return null;
  const crystals = [pick(ends)];
  if (shape.crystals > 1) {
    if (others.length === 0) return null;
    crystals.push(pick(others));
  }
  const order = shuffler(next)(pillars);
  const setting = order.map(() => between(next, [0, 3]));
  const board: BeamData = {
    n,
    light,
    pillars: order.map(({ x, y, pieces, dirs }, i) => ({
      x,
      y,
      pieces: pieces.join(""),
      turns: dirs.map((d, z) =>
        pieces[z] === "." ? 0 : (d + 4 - (setting[i] ?? 0)) % 4,
      ),
      // Every pillar has to be turned; half a turn is nothing to a `t`.
      start:
        ((setting[i] ?? 0) +
          (pieces.every((c) => c === "." || bendOf(c) === "t")
            ? pick([1, 3])
            : between(next, [1, 3]))) %
        4,
    })),
    crystals: shuffler(next)(crystals),
  };
  // Asked here first: trying all settings of a hard board takes long.
  const { back, levels } = visitsOf(trace(board, setting));
  if (!isIn(back, shape.back) || levels < shape.levels) return null;
  return { board, setting };
}

/** More pieces, none of them in the way of the light when it lies right. */
function withSpare(
  next: () => number,
  board: BeamData,
  setting: readonly number[],
  often: number,
): BeamData {
  let best = board;
  for (const [i, { pieces }] of board.pillars.entries()) {
    for (let z = 0; z < LEVELS; z++) {
      if (pieces[z] !== "." || next() >= often) continue;
      const piece = PIECES[between(next, [0, PIECES.length - 1])] ?? "t";
      const more = withPiece(best, i, z, piece, between(next, [0, 3]));
      if (isSolved(more, setting)) best = more;
    }
  }
  return best;
}

const withPiece = (
  board: BeamData,
  pillar: number,
  level: number,
  piece: Piece,
  turn: number,
): BeamData => ({
  ...board,
  pillars: board.pillars.map((p, i) =>
    i === pillar
      ? {
          ...p,
          pieces: [...p.pieces]
            .map((c, z) => (z === level ? piece : c))
            .join(""),
          turns: p.turns.map((q, z) => (z === level ? turn : q)),
        }
      : p,
  ),
});

/** Without the pieces that the light never gets to. */
function withoutDead(board: BeamData, { lit }: Study): BeamData {
  let best = board;
  for (const [i, { x, y, pieces }] of board.pillars.entries()) {
    for (const [z, piece] of [...pieces].entries()) {
      if (piece === "." || lit.has(placeOf({ x, y, z }))) continue;
      best = withPiece(best, i, z, ".", 0);
    }
  }
  return best;
}

const without = <T>(list: readonly T[], i: number): T[] =>
  list.filter((_, k) => k !== i);

/** The ways of the light that reach all crystals, each up to the last one. */
function* winning(board: BeamData) {
  const { pillars, crystals } = board;
  for (let k = 0; k < 4 ** pillars.length; k++) {
    const setting = pillars.map((_, i) => (k >> (2 * i)) & 3);
    const rays = trace(board, setting);
    if (!litOf(board, rays).every(Boolean)) {
      yield { setting, rays, way: null };
      continue;
    }
    const last = Math.max(
      ...crystals.map((c) =>
        rays.findIndex((r) => r.x === c.x && r.y === c.y && r.z === c.z),
      ),
    );
    yield { setting, rays, way: rays.slice(0, last + 1) };
  }
}

const placeOf = ({ x, y, z }: Cell) => `${x}${y}${z}`;

/** The pillars that bend the light on a way, and what the way is like. */
function visitsOf(way: readonly Ray[]) {
  const visits = way.flatMap(({ pillar, from, to }, i) => {
    const isBent = pillar >= 0 && to !== from;
    // Up or down in a pillar it is still the same visit.
    return isBent && way[i - 1]?.pillar !== pillar ? [pillar] : [];
  });
  const met = new Set(visits);
  return {
    visits: visits.length,
    /** Visits to a pillar that bent the light before, and how many such. */
    again: visits.length - met.size,
    back: [...met].filter((p) => visits.indexOf(p) < visits.lastIndexOf(p))
      .length,
    levels: new Set(way.map(({ z }) => z)).size,
  };
}

/** What comes of all settings. */
type Study = {
  effort: number;
  /** Of the setting with the least effort. */
  quarters: number;
  way: ReturnType<typeof visitsOf>;
  routes: number;
  /** Pillars without which nothing wins. */
  needed: number;
  /** Every cell the light ever gets to. */
  lit: ReadonlySet<string>;
};

/** Null when no setting wins. */
function studyOf(board: BeamData): Study | null {
  const { pillars } = board;
  const lit = new Set<string>();
  const routes = new Set<string>();
  let best: Omit<Study, "lit" | "routes" | "needed"> | null = null;
  for (const { setting, rays, way } of winning(board)) {
    for (const ray of rays) lit.add(placeOf(ray));
    if (!way) continue;
    routes.add(way.map(placeOf).join(" "));
    // A quarter back counts as one on: so a mirrored level is as hard.
    const quarters = pillars.reduce((sum, { start }, i) => {
      const on = ((setting[i] ?? 0) - start + 4) % 4;
      return sum + Math.min(on, 4 - on);
    }, 0);
    const found = visitsOf(way);
    const effort = 50 * quarters + 100 * found.again;
    if (!best || effort < best.effort) best = { effort, quarters, way: found };
  }
  if (!best) return null;
  const needed = pillars.filter((_, i) =>
    isDark({ ...board, pillars: without(pillars, i) }),
  ).length;
  return {
    ...best,
    effort: best.effort + 100 * needed,
    routes: routes.size,
    needed,
    lit,
  };
}

/** Whether no setting wins. */
function isDark(board: BeamData): boolean {
  for (const { way } of winning(board)) if (way) return false;
  return true;
}

function effortOf(data: unknown): number {
  const board = parseBoard(data);
  const study = board && studyOf(board);
  if (!study) throw new Error("effortOf: a level without a known way");
  return study.effort;
}

/** The level in a mirror: `swap` changes x and y, else x or y runs back. */
function mirrored(data: BeamData, by: "swap" | "x" | "y"): BeamData {
  const { n, light } = data;
  const move = <At extends { x: number; y: number }>(at: At): At => ({
    ...at,
    x: by === "swap" ? at.y : by === "x" ? n - 1 - at.x : at.x,
    y: by === "swap" ? at.x : by === "y" ? n - 1 - at.y : at.y,
  });
  // The sides count clockwise from north; in a mirror they count back.
  const first = { swap: 3, x: 0, y: 2 }[by];
  const isAlongX = light.side === "N" || light.side === "S";
  const isBack = by === (isAlongX ? "x" : "y");
  return {
    ...data,
    light: {
      ...light,
      side: SIDES[(first + 4 - SIDES.indexOf(light.side)) % 4] as Side,
      at: isBack ? n - 1 - light.at : light.at,
    },
    pillars: data.pillars.map((p) => ({
      ...move(p),
      start: (4 - p.start) % 4,
      turns: p.turns.map((q, z) => {
        const bend = bendOf(p.pieces[z] as Piece);
        if (!bend) return 0;
        // A `t` joins west and north, or a quarter on west and south.
        return ((bend === "t" ? (by === "swap" ? 0 : 1) : first) + 4 - q) % 4;
      }),
    })),
    crystals: data.crystals.map(move),
  };
}

const lying = (data: BeamData, turn: Turn): BeamData => {
  let to = data;
  if (turn & 1) to = mirrored(to, "swap");
  if (turn & 2) to = mirrored(to, "x");
  if (turn & 4) to = mirrored(to, "y");
  return to;
};

/** What is left of a level when only its play counts. */
function plain({ n, light, pillars, crystals }: BeamData): string {
  const least = (texts: string[]) => texts.sort()[0];
  return canonical({
    n,
    light,
    pillars: pillars
      .map(({ x, y, pieces, turns }) => {
        const kinds = pieces.toLowerCase();
        // How a pillar stands at the start is not seen as another level, and a
        // `t` turned by half looks as before.
        const lies = [0, 1, 2, 3].map((by) =>
          turns
            .map((q, z) =>
              kinds[z] === "." ? 0 : (q + by) % (kinds[z] === "t" ? 2 : 4),
            )
            .join(""),
        );
        return `${x}${y}${kinds}${least(lies)}`;
      })
      .sort(),
    crystals: crystals.map(placeOf).sort(),
  });
}

/** Whether the light never comes along some line at the edge of the board. */
function hasDeadLine({ n }: BeamData, { lit }: Study): boolean {
  const cells = [...lit];
  const far = String(n - 1);
  return [
    (c: string) => c[0] === "0",
    (c: string) => c[0] === far,
    (c: string) => c[1] === "0",
    (c: string) => c[1] === far,
  ].some((isOn) => !cells.some(isOn));
}

const isIn = (n: number, [least, most]: Range) => n >= least && n <= most;

/** Random boards looked at for one that can be won. */
const STARTS = 200_000;
/** The reason when none of them can. */
const NO_DRAW = "no draw";
/**
 * At most this share of the floor the light never crosses, whatever one turns: a
 * third, and on the largest board one cell more, as in a hand-made level.
 */
const UNLIT = 9 / 25;

/** How many cells of the floor the light never crosses at any height. */
const unlitIn = ({ n }: BeamData, { lit }: Study): number =>
  n * n - new Set([...lit].map((cell) => cell.slice(0, 2))).size;

/** One level, or why it is none for `aim`. */
function drawn(next: () => number, aim: Ranked): ReturnType<Generator["make"]> {
  const shape = SHAPES[aim];
  let from: ReturnType<typeof draw> = null;
  for (let n = 0; n < STARTS && !from; n++) from = draw(next, shape);
  if (!from) return { no: NO_DRAW };
  const full = withSpare(next, from.board, from.setting, shape.spare);
  const study = studyOf(full);
  if (!study) return { no: "no way" };
  const { way, routes, quarters, effort, lit } = study;
  const board = withoutDead(full, study);
  const { pillars, crystals } = board;
  if (litOf(board, trace(board, startOf(board))).some(Boolean)) {
    return { no: "lit at the start" };
  }
  if (study.needed < pillars.length) return { no: "pillar not needed" };
  if (routes > shape.routes) return { no: "many ways" };
  if (way.levels < shape.levels || !isIn(way.back, shape.back)) {
    return { no: "off the size table" };
  }
  // As many quarters as pillars, all together: a pillar may stand right already
  // when another one needs two.
  if (quarters < pillars.length) return { no: "nearly solved" };
  if (!isIn(effort, shape.effort)) return { no: "off the size table" };
  const pieces = pillars.flatMap((p) => [...p.pieces] as Piece[]);
  const used = pieces.filter((piece) => piece !== ".");
  if (new Set(used.map(isMirror)).size < 2) return { no: "one material" };
  if (hasDeadLine(board, study)) return { no: "dead line" };
  const unlit = unlitIn(board, study);
  if (unlit > UNLIT * board.n ** 2) return { no: "dead floor" };
  if (aim === "easy" && !direct(board)) return { no: "not direct" };
  const best = bestTurn(board, {
    turned: lying,
    isLost: () => false, // a piece may show after a turn of the view
    solve: (data) => ({ data }),
    seen,
  });
  if (!best || (aim === "easy" && !best.isHome)) return { no: "hidden" };
  return {
    data: best.data,
    effort,
    prompt: PROMPTS[crystals.length - 1],
    facts: {
      size: board.n,
      pillars: pillars.length,
      crystals: crystals.length,
      pieces: used.length,
      "visits to pillars": way.visits,
      "pillars it comes back to": way.back,
      "levels of the light": way.levels,
      "quarters to turn, either way": quarters,
      "ways of the light that win": routes,
      "cells never lit": board.n ** 2 * LEVELS - lit.size,
      "floor cells never lit": unlit,
    },
  };
}

/** Levels drawn for one try. */
const DRAWS = 20;

/**
 * All easy boards that come out of this, by `same`: among 20,000 made from fresh
 * seeds were so many different ones, and none only once. To be counted again when
 * the easy recipe changes.
 */
const EASY_POOL = 72;

const beam: Generator = {
  make(next, aim) {
    let made = drawn(next, aim);
    for (let n = 1; n < DRAWS && "no" in made; n++) {
      // It was looked for long enough.
      if (made.no === NO_DRAW) break;
      made = drawn(next, aim);
    }
    return made;
  },
  same: (data) =>
    TURNS.map((turn) => plain(lying(data as BeamData, turn))).sort()[0],
  effortOf,
  pool: () => ({ "easy boards": EASY_POOL }),
};

export const maker = (): Generator => ({ ...beam });
