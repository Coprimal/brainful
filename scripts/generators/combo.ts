// Makes Challenge Rooms. A room in which each of several mechanics is needed
// hardly ever comes out of a random drawing, so each one starts as the hand-made
// room of its prompt and walks away from it: small changes one after the other,
// each kept only when the room is still a fair puzzle, until at least half of it
// differs from every other room of that prompt. What is in the room stays the
// same, since the prompt names it.
import { canonical } from "../../src/core/canonical.ts";
import {
  BASE,
  type Box,
  CAMERA,
  cellBox,
  HOME_ANGLE,
  STEP,
} from "../../src/core/iso.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  BOX_INSET,
  type Boxed,
  replayRoom,
  search,
  WELL,
} from "../../src/core/room.ts";
import {
  type ComboData,
  direct,
  solution,
} from "../../src/core/types/combo.ts";
import {
  type ComboGame,
  gameOf,
  type Hall,
  hallOf,
  levelProblem,
  type Mechanic,
  mechanicsOf,
  type RailPart,
  type State,
  WAYS,
  type WheelPart,
} from "../../src/core/types/combo-sim.ts";
import { mirrors, TURNS, type Turn, turnCell } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Range, turned } from "./room-kit.ts";

/**
 * The prompts by what is in their rooms: the items in order, every spring as
 * ">", and then how many rails, turntables and soft cells there are.
 */
const PROMPTS: Readonly<Record<Ranked, Readonly<Record<string, string>>>> = {
  easy: {
    ">FGS 0 1 0":
      "Turn the turntable and let the spring throw you up. Take the gem, then reach the flag.",
    "FGSW 0 1 0":
      "Turn the turntable and let the fan lift you. Take the gem, then reach the flag.",
    "BFGPSp 0 0 0":
      "Push the crate onto the plate to raise the lift. Take the gem, then reach the flag.",
    "FGOSW 0 0 0":
      "Let the fan lift you, and lift the crate with a bubble. Take the gem, then reach the flag.",
    "0FGS 1 0 0":
      "Let the water out and send the block along its rail. Take the gem, then reach the flag.",
    ">FFGSS 0 0 0":
      "One press moves you both. Climb onto a head and use the spring to take the gem, then bring each one to a flag.",
    "+1FS 0 0 0":
      "Let the water in and pull the metal block with your magnet, then reach the flag.",
    "BFGS 1 0 0":
      "Send the block along its rail and push the crate. Take the gem, then reach the flag.",
  },
  medium: {
    ">>FGS 1 0 0":
      "Move the block along its rail and let the springs throw you up. Take the gem, then reach the flag.",
    "FGGSW 0 0 1":
      "The cell with dots sinks a step each time you leave it, and the fan lifts you. Take both gems, then reach the flag.",
    "CFPSp 0 0 0":
      "Push the crate, send it back to its old place, and let the lift take you up to the flag.",
    "-BFGOS 0 0 0":
      "Push the crates, lift one with a bubble, and drive the metal block away with your magnet. Take the gem, then reach the flag.",
    "02CFGS 0 0 0":
      "Let the water out and in again, push the crate and send it back to its old place. Take the gem, then reach the flag.",
    "CFFSS 0 0 0":
      "One press moves you both. Climb onto a head, push the crate and send it back to its old place, then bring each one to a flag.",
    "+BFPSp 0 0 0":
      "Push the crate, pull the metal block with your magnet and let the lift go up. Then reach the flag.",
    "FGOS 0 1 1":
      "Lift the crate with a bubble, turn the turntable and let the cell with dots sink. Take the gem, then reach the flag.",
  },
  hard: {
    ">FGGSWW 0 1 0":
      "Turn the turntable, and let the spring and the fans take you up. Take both gems, then reach the flag.",
    "+FGPSp 0 1 0":
      "Pull the metal block with your magnet, turn the turntable and let the lift go up. Take the gem, then reach the flag.",
    "BCFGGSW 0 1 0":
      "Push the crates, send one back to its old place, turn the turntable and let the fan lift you. Take both gems, then reach the flag.",
    "-02>>FGGS 2 0 0":
      "Let the water out and in again, drive the metal block away with your magnet, and use the blocks on rails and the springs. Take both gems, then reach the flag.",
    "FFSS 0 1 1":
      "One press moves you both. Climb onto a head, turn the turntable and let the cell with dots sink, then bring each one to a flag.",
    "BCFGGSW 0 1 1":
      "Push the crates, send one back to its old place, turn the turntable, let the cell with dots sink and let the fan lift you. Take both gems, then reach the flag.",
    ">FGGOSW 1 1 0":
      "Lift the crate with a bubble, send the block along its rail, turn the turntable and glide from high edges. Take both gems, then let the spring throw you to the flag.",
    "FFGOSS 0 1 0":
      "One press moves you both. Climb onto a head, turn the turntable and lift the crate with a bubble. Take the gem, then bring each one to a flag.",
  },
};

/** What `PROMPTS` calls a room. */
function kindOf({ items, rails = [], wheels = [], soft = [] }: ComboData) {
  const things = [...items.join("")]
    .filter((c) => c !== ".")
    .map((c) => ("^v<".includes(c) ? ">" : c))
    .sort();
  const sinking = soft.join("").split("#").length - 1;
  return `${things.join("")} ${rails.length} ${wheels.length} ${sinking}`;
}

/** A room with more positions makes the hints slow on a phone. */
const POSITIONS = 2_300;

/** What a room of each aim has to be like. */
type Shape = {
  moves: Range;
  uses: Range;
  effort: Range;
  /** At most this share of the cells may be as in another room of the prompt. */
  like: number;
  /** Steps tried on a walk, and how many changes each makes at once. */
  steps: number;
  changes: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    moves: [6, 10],
    uses: [1, 3],
    effort: [0, 24],
    like: 0.5,
    steps: 5000,
    changes: [1, 3],
  },
  medium: {
    moves: [12, 18],
    uses: [2, 9],
    effort: [25, 50],
    like: 0.45,
    steps: 1500,
    changes: [1, 3],
  },
  hard: {
    moves: [20, 34],
    uses: [4, 99],
    effort: [55, 999],
    like: 0.5,
    steps: 1500,
    changes: [1, 1],
  },
};

/** How far from the wanted number of moves a room may be on the walk. */
const SLACK = 4;
/** How often a walk takes a step back to the room where it began. */
const BACK = 0.4;
/** At most this share of the cells nobody and nothing ever comes to. */
const DEAD = 1 / 4;
/** The most rooms with one prompt. */
const MOST = 30;

const turnDir = (dir: string, turn: Turn): string => {
  let to = "URDL".indexOf(dir);
  if (to < 0) return dir; // straight up
  if (turn & 1) to = 3 - to;
  if (turn & 2) to = (4 - to) % 4;
  if (turn & 4) to = (6 - to) % 4;
  return "URDL"[to] as string;
};

const ARROWS = "^>v<";

function lying(data: ComboData, turn: Turn): ComboData {
  const { rails, wheels, soft } = data;
  const [w, h] = [data.ground[0]?.length ?? 0, data.ground.length];
  const to = <At extends { x: number; y: number }>(at: At): At => ({
    ...at,
    ...turnCell(at, w, h, turn),
  });
  const arrow = (c: string) => {
    const i = ARROWS.indexOf(c);
    if (i < 0) return c;
    return ARROWS["URDL".indexOf(turnDir("URDL"[i] as string, turn))] as string;
  };
  const maps = turned(data, ["ground", "items"], turn);
  return {
    ...maps,
    items: maps.items.map((row) => [...row].map(arrow).join("")),
    ...(soft && { soft: turned({ soft }, ["soft"], turn).soft }),
    ...(rails && {
      rails: rails.map((rail) => ({
        ...to(rail),
        dir: turnDir(rail.dir, turn) as RailPart["dir"],
      })),
    }),
    ...(wheels && {
      wheels: wheels.map((wheel) => ({
        ...to(wheel),
        arms: [..."URDL"]
          .map((side) => {
            const from = [..."URDL"].findIndex(
              (s) => turnDir(s, turn) === side,
            );
            return wheel.arms[from];
          })
          .join(""),
      })),
    }),
  };
}

/**
 * The turns in which a room plays as before. A turntable goes clockwise only, so
 * a mirrored room with one is another room.
 */
const turnsOf = ({ wheels = [] }: ComboData): readonly Turn[] =>
  wheels.length > 0 ? TURNS.filter((turn) => !mirrors(turn)) : TURNS;

/** What comes of all plays of a room. */
type Explored = {
  moves: number;
  /** The fewest moves that use a mechanic on any way of so few moves. */
  uses: number;
  positions: number;
  lost: number;
  /** 1 for the cells that somebody or something ever comes to. */
  isUsed: Uint8Array;
};

/**
 * Null above POSITIONS, without a way, when its moves are not in range or when a
 * way is found that does not use one of the `needed` mechanics.
 */
function explored(
  game: ComboGame,
  [least, most]: Range = [0, POSITIONS],
  needed: readonly Mechanic[] = [],
): Explored | null {
  const states = [game.start];
  const indexes = new Map([[game.key(game.start), 0]]);
  const moves = [0];
  const uses = [0];
  /** A bit for each needed mechanic that some way to a state does not use. */
  const spared = [2 ** needed.length - 1];
  const bitsOf = (used: readonly Mechanic[]) =>
    used.reduce((bits, one) => bits | (1 << needed.indexOf(one)), 0);
  const before: number[][] = [[]];
  const won: number[] = [];
  const isUsed = new Uint8Array(game.start.floor.length);
  for (const [i, state] of states.entries()) {
    for (const { cell } of [...state.walkers, ...state.boxes]) isUsed[cell] = 1;
    if (won.length === 0 && (moves[i] as number) > most) return null;
    if (game.isWon(state)) {
      if (won.length === 0 && (moves[i] as number) < least) return null;
      if (spared[i] !== 0) return null;
      won.push(i);
      continue;
    }
    for (const move of game.moves(state)) {
      const { walkers, boxes } = move.trace;
      for (const stops of [
        ...Object.values(walkers),
        ...Object.values(boxes),
      ]) {
        for (const { cell } of stops) isUsed[cell] = 1;
      }
      const key = game.key(move.state);
      const used = (uses[i] as number) + (move.isUse ? 1 : 0);
      let to = indexes.get(key);
      if (to === undefined) {
        if (states.length >= POSITIONS) return null;
        to = states.length;
        indexes.set(key, to);
        states.push(move.state);
        moves.push((moves[i] as number) + 1);
        uses.push(used);
        spared.push(0);
        before.push([]);
      } else if (moves[to] === (moves[i] as number) + 1) {
        uses[to] = Math.min(uses[to] as number, used);
      }
      before[to]?.push(i);
      if (needed.length > 0) {
        spared[to] =
          (spared[to] as number) | ((spared[i] as number) & ~bitsOf(move.uses));
      }
    }
  }
  const first = won[0];
  if (first === undefined) return null;
  const fewest = moves[first] as number;
  const ends = won.filter((i) => moves[i] === fewest);
  const winning = new Set(won);
  for (const i of winning) for (const j of before[i] ?? []) winning.add(j);
  return {
    moves: fewest,
    uses: Math.min(...ends.map((i) => uses[i] as number)),
    positions: states.length,
    lost: states.length - winning.size,
    isUsed,
  };
}

const effortFrom = (
  data: ComboData,
  { moves, uses }: Pick<Explored, "moves" | "uses">,
): number =>
  moves +
  3 * uses +
  5 * (data.items.join("").split("G").length - 1) +
  10 * (mechanicsOf(data).length - 2);

function effortOf(data: unknown): number {
  const room = data as ComboData;
  const found =
    levelProblem(data) === undefined && explored(gameOf(hallOf(room)));
  if (!found) throw new Error("effortOf: a room without a known way");
  return effortFrom(room, found);
}

/** A room with what comes of all its plays. */
type Judged = { data: ComboData; found: Explored };

/** Whether a mechanic could go and the room still had a way, as `idle` asks it. */
const isIdle = ({ data }: Judged): boolean =>
  mechanicsOf(data).some((mechanic) => {
    const game = gameOf(hallOf(data), mechanic);
    return search(game, game.start, POSITIONS).kind !== "none";
  });

const putIn = (rows: readonly string[], x: number, y: number, c: string) =>
  rows.map((row, k) =>
    k === y ? row.slice(0, x) + c + row.slice(x + 1) : row,
  );

/** The room with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, data: ComboData): ComboData | null {
  const { ground, items, soft, rails = [], wheels = [] } = data;
  const [w, h] = [ground[0]?.length ?? 0, ground.length];
  const any = (least: number, most: number) => between(next, [least, most]);
  const [x, y] = [any(0, w - 1), any(0, h - 1)];
  const at = (rows: readonly string[], cx = x, cy = y) => rows[cy]?.[cx] ?? ".";
  const kind = next();
  if (kind < 0.45) {
    const z = String(any(0, 3));
    if (at(ground) === "." || at(ground) === z) return null;
    return { ...data, ground: putIn(ground, x, y, z) };
  }
  if (kind < 0.75) {
    // Something goes to another cell, or changes places with what is there.
    const full = items.flatMap((row, cy) =>
      [...row].flatMap((c, cx) => (c === "." ? [] : [{ c, cx, cy }])),
    );
    const from = full[any(0, full.length - 1)];
    if (!from || from.c === at(items)) return null;
    const moved = putIn(items, from.cx, from.cy, at(items));
    return { ...data, items: putIn(moved, x, y, from.c) };
  }
  // The parts that are no plain item.
  const parts: (() => ComboData | null)[] = [];
  if (ARROWS.includes(at(items))) {
    const arrow = ARROWS[any(0, 3)] ?? "^";
    parts.push(() => ({ ...data, items: putIn(items, x, y, arrow) }));
  }
  if (soft?.some((row) => row.includes("#"))) {
    parts.push(() => {
      const cells = soft.flatMap((row, cy) =>
        [...row].flatMap((c, cx) => (c === "#" ? [{ cx, cy }] : [])),
      );
      const from = cells[any(0, cells.length - 1)];
      if (!from || at(soft) === "#") return null;
      return {
        ...data,
        soft: putIn(putIn(soft, from.cx, from.cy, "."), x, y, "#"),
      };
    });
  }
  for (const [n, rail] of rails.entries()) {
    parts.push(() => {
      const other: RailPart =
        next() < 0.5
          ? {
              ...rail,
              x: rail.x + any(-1, 1),
              y: rail.y + any(-1, 1),
              z: Math.max(0, rail.z + any(-1, 1)),
            }
          : {
              ...rail,
              dir: WAYS[any(0, WAYS.length - 1)] ?? "U",
              len: any(1, 3),
            };
      return { ...data, rails: rails.map((r, i) => (i === n ? other : r)) };
    });
  }
  for (const wheel of wheels) {
    parts.push(() => {
      const arms = [...wheel.arms];
      arms[any(0, 3)] = "-0123"[any(0, 4)] ?? "-";
      return { ...data, wheels: [{ ...wheel, arms: arms.join("") }] };
    });
    parts.push(() => ({ ...data, wheels: [{ ...wheel, middle: any(0, 2) }] }));
    parts.push(() => movedWheel(next, data, wheel, x, y));
  }
  return parts[any(0, parts.length - 1)]?.() ?? null;
}

/** The turntable somewhere else, with new ground where it was. */
function movedWheel(
  next: () => number,
  data: ComboData,
  wheel: WheelPart,
  x: number,
  y: number,
): ComboData {
  const ground = data.ground.map((row, cy) =>
    [...row]
      .map((c, cx) => {
        if (Math.abs(cx - x) <= 1 && Math.abs(cy - y) <= 1) return ".";
        return c === "." ? String(between(next, [0, 3])) : c;
      })
      .join(""),
  );
  return { ...data, ground, wheels: [{ ...wheel, x, y }] };
}

/** How far a number is out of a range. */
const offBy = (n: number, [least, most]: Range): number =>
  Math.max(least - n, n - most, 0);

/** How far the plays of a room are from the size table. */
function offTable({ data, found }: Judged, aim: Ranked): number {
  const { moves, uses, effort } = SHAPES[aim];
  return (
    offBy(found.moves, moves) +
    offBy(found.uses, uses) +
    offBy(effortFrom(data, found), effort)
  );
}

/** Where a top is looked at, as `seenShare` does it: 5 x 5 points. */
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9];
/** How fast the line to the eye rises. */
const RISE = Math.tan((CAMERA * Math.PI) / 180) / STEP;

/**
 * The cells that show less than half of their tops in each of these `views`; a
 * view is so many quarter turns away from the first. The top of a cell is that
 * of the highest of the `things` on it. `seen` asks the same of a whole play,
 * only much slower: a point is hidden when the line from it to the eye goes
 * through something higher.
 */
function hiddenIn(
  w: number,
  floor: readonly number[],
  views: readonly number[],
  things: readonly Boxed[] = [],
): number[] {
  const at = (i: number) => [i % w, Math.floor(i / w)] as const;
  const cells = floor.map((z, i) =>
    cellBox(...at(i), -BASE, z === WELL ? -BASE : z),
  );
  const tops = [...cells];
  const on = things.map(({ cell, z }) => {
    const box = cellBox(...at(cell), z, z + 1, BOX_INSET);
    if (box.z1 > (tops[cell]?.z1 ?? 0)) tops[cell] = box;
    return box;
  });
  const boxes = [...cells, ...on];
  const isSeen = ({ x0, x1, y0, y1, z1: z }: Box, view: number): boolean => {
    const angle = ((HOME_ANGLE + 90 * view) * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const isOver = (x: number, y: number) => (b: Box) => {
      const [ax, bx] = [(b.x0 - x) / sin, (b.x1 - x) / sin];
      const [ay, by] = [(b.y0 - y) / cos, (b.y1 - y) / cos];
      const under = (b.z0 - z) / RISE;
      const from = Math.max(Math.min(ax, bx), Math.min(ay, by), under, 0);
      const to = Math.min(Math.max(ax, bx), Math.max(ay, by));
      return from < Math.min(to, (b.z1 - z) / RISE);
    };
    const high = boxes.filter((b) => b.z1 > z);
    const open = SAMPLES.flatMap((u) =>
      SAMPLES.filter(
        (v) => !high.some(isOver(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v)),
      ),
    );
    return 2 * open.length >= SAMPLES.length ** 2;
  };
  return tops.flatMap((box, i) =>
    box.z1 === -BASE || views.some((view) => isSeen(box, view)) ? [] : [i],
  );
}

/**
 * How many cells do not show in any of the `views` at one moment of a play: all
 * of them, or those with somebody or something on them.
 */
function hiddenAt(
  { w, items }: Hall,
  { floor, water, boxes, walkers, left }: State,
  views: readonly number[],
  isAll: boolean,
): number {
  const dry = boxes.filter(({ z }) => z >= water);
  const tops = floor.map((z) => Math.max(z, water));
  const isOn = (i: number) =>
    left.includes(i) ||
    !".SGBOC+-".includes(items[i] ?? ".") ||
    [...walkers, ...dry].some(({ cell }) => cell === i);
  return hiddenIn(w, tops, views, dry).filter((i) => isAll || isOn(i)).length;
}

const IN_ALL_VIEWS = [0, 1, 2, 3];

/**
 * How much of a room is hidden before its first move: cells that no view shows,
 * on easy the first view, and things that the first view does not show.
 */
function hiddenAtStart(data: ComboData, aim: Ranked): number {
  const hall = hallOf(data);
  const { start } = gameOf(hall);
  if (aim === "easy") return hiddenAt(hall, start, [0], true);
  return (
    hiddenIn(hall.w, hall.floor, IN_ALL_VIEWS).length +
    hiddenAt(hall, start, [0], false)
  );
}

/**
 * By the room itself, for as long as it is in use. This is right only because a
 * room is never changed in place: each change makes a new one.
 */
const shownWays = new WeakMap<ComboData, string>();

/** The moves of the shown way; a room is solved once for all that ask. */
function shownWay(data: ComboData): string {
  const known = shownWays.get(data);
  if (known !== undefined) return known;
  const moves = solution(data)?.moves ?? "";
  shownWays.set(data, moves);
  return moves;
}

/**
 * Whether the shown way can be followed: what `seen` says, only much faster. On
 * easy the first view shows every cell all the time.
 */
function isInSight(data: ComboData, aim: Ranked): boolean {
  const hall = hallOf(data);
  const isEasy = aim === "easy";
  return replayRoom(gameOf(hall), shownWay(data)).states.every((state, n) => {
    const views = isEasy || n === 0 ? [0] : IN_ALL_VIEWS;
    return hiddenAt(hall, state, views, isEasy) === 0;
  });
}

/**
 * The cells at the same place with the same height and thing, as a share. A
 * turntable counts as its middle and its four arms.
 */
function likeness(a: ComboData, b: ComboData): number {
  const cellsOf = ({ ground, items, wheels = [] }: ComboData) => {
    const things = [...items.join("")];
    const cells = new Map(
      [...ground.join("")].flatMap((z, i) =>
        z === "." ? [] : [[String(i), `${z}${things[i]}`]],
      ),
    );
    for (const { x, y, middle, arms } of wheels) {
      for (const [i, z] of [middle, ...arms].entries()) {
        cells.set(`${i} of the turntable at ${x} ${y}`, String(z));
      }
    }
    return cells;
  };
  const own = cellsOf(b);
  return Math.max(
    ...turnsOf(a).map((turn) => {
      const lies = lying(a, turn);
      if (lies.ground.length !== b.ground.length) return 0;
      const both = [...cellsOf(lies)].filter(([k, c]) => own.get(k) === c);
      return both.length / own.size;
    }),
  );
}

/** Where the things of a room are, whatever its ground is like. */
function furnitureOf({ items, soft, rails = [], wheels = [] }: ComboData) {
  const cellsOf = (parts: readonly { x: number; y: number }[]) =>
    parts.map(({ x, y }) => `${x}${y}`).sort();
  return canonical({
    items,
    soft: soft ?? [],
    rails: cellsOf(rails),
    wheels: cellsOf(wheels),
  });
}

/** Whether all things are where another room has them, in one of its turns. */
function hasFurnitureOf(
  others: readonly ComboData[],
  data: ComboData,
): boolean {
  const own = new Set(
    turnsOf(data).map((turn) => furnitureOf(lying(data, turn))),
  );
  return others.some((other) => own.has(furnitureOf(other)));
}

/** The rows once without each of the characters that `isOne` names. */
const without = (rows: readonly string[], isOne: (c: string) => boolean) =>
  rows.flatMap((row, y) =>
    [...row].flatMap((c, x) => (isOne(c) ? [putIn(rows, x, y, ".")] : [])),
  );

/** Whether a room has a way of no fewer moves, or too many positions to tell. */
function isNoShorter(data: ComboData, moves: number): boolean {
  const game = gameOf(hallOf(data));
  const r = search(game, game.start, POSITIONS);
  return (
    r.kind === "unknown" || (r.kind === "found" && r.moves.length >= moves)
  );
}

/**
 * How many parts could go: without them the room has a way that takes no fewer
 * moves. What only stands in the way is no such part, for it has to be moved or
 * gone around.
 */
function spareParts({ data, found }: Judged): number {
  const { items, soft = [], rails = [] } = data;
  const less: ComboData[] = [
    ...without(items, (c) => !".SFpq".includes(c)).map((rows) => ({
      ...data,
      items: rows,
    })),
    ...without(soft, (c) => c === "#").map((rows) => ({ ...data, soft: rows })),
    ...rails.map((rail) => ({
      ...data,
      rails: rails.filter((other) => other !== rail),
    })),
  ];
  return less.filter((room) => isNoShorter(room, found.moves)).length;
}

/**
 * Whether the way goes as the prompt tells it: every box and every block on a
 * rail is moved, somebody steps on every spring and every fan, and where a
 * spring throws to the flag, it does so at the end.
 */
function isAsTold(data: ComboData): boolean {
  const hall = hallOf(data);
  const game = gameOf(hall);
  const { states } = replayRoom(game, shownWay(data));
  const isMoved = game.start.boxes.every((box, n) =>
    states.some(
      ({ boxes }) => boxes[n]?.cell !== box.cell || boxes[n]?.z !== box.z,
    ),
  );
  // Every move with the state before it; the one on a way is found by its end.
  const moves = states
    .slice(1)
    .map((end, n) =>
      game
        .moves(states[n] as State)
        .find(({ state }) => game.key(state) === game.key(end)),
    );
  const stops = moves.flatMap((move) =>
    move
      ? [
          ...move.state.walkers,
          ...Object.values(move.trace.walkers).flat(),
        ].map(({ cell }) => cell)
      : [],
  );
  const isTrodden = [
    ...Object.keys(hall.springs).map(Number),
    ...hall.fans,
  ].every((cell) => hall.starts.includes(cell) || stops.includes(cell));
  const isThrown =
    !PROMPTS.hard[kindOf(data)]?.includes("throw you to the flag") ||
    moves.at(-1)?.uses.includes("spring") === true;
  return isMoved && isTrodden && isThrown;
}

/** How many cells nobody and nothing ever comes to. */
const unusedIn = ({ isUsed }: Explored): number =>
  isUsed.filter((is) => is === 0).length;

/** Whether nobody and nothing ever comes onto some line along the edge. */
function hasDeadLine({ ground }: ComboData, isUsed: Uint8Array): boolean {
  const w = ground[0]?.length ?? 0;
  const last = w * (ground.length - 1);
  const has = (isOn: (i: number) => boolean) =>
    isUsed.some((is, i) => is === 1 && isOn(i));
  return !(
    has((i) => i < w) &&
    has((i) => i >= last) &&
    has((i) => i % w === 0) &&
    has((i) => i % w === w - 1)
  );
}

/**
 * What a room has to pass, the quick ones first, and how far it is from that: 0
 * is there. `others`: the rooms of the same prompt, the hand-made one first.
 */
const CHECKS: readonly {
  no: string;
  misses: (judged: Judged, aim: Ranked, others: readonly ComboData[]) => number;
}[] = [
  { no: "off the size table", misses: offTable },
  {
    no: "dead cells",
    misses: ({ data, found }) =>
      Math.max(unusedIn(found) - DEAD * found.isUsed.length, 0) +
      (hasDeadLine(data, found.isUsed) ? 1 : 0),
  },
  { no: "not as told", misses: ({ data }) => (isAsTold(data) ? 0 : 1) },
  {
    no: "hidden",
    misses: ({ data }, aim) => (isInSight(data, aim) ? 0 : 1),
  },
  { no: "spare part", misses: spareParts },
  { no: "idle", misses: (judged) => (isIdle(judged) ? 1 : 0) },
  {
    no: "same furniture",
    misses: ({ data }, _aim, others) => (hasFurnitureOf(others, data) ? 1 : 0),
  },
  {
    no: "too like another room",
    misses: ({ data }, aim, others) =>
      Math.max(...others.map((other) => likeness(other, data))) >
      SHAPES[aim].like
        ? 1
        : 0,
  },
  {
    no: "not direct",
    misses: ({ data }, aim) => (direct(data) === (aim === "easy") ? 0 : 1),
  },
];

/** The first check that a room does not pass, and how far it is from it. */
function failOf(judged: Judged, aim: Ranked, others: readonly ComboData[]) {
  for (const [check, { misses }] of CHECKS.entries()) {
    const by = misses(judged, aim, others);
    if (by > 0) return { check, by };
  }
  return null;
}

/** A room far away from `from` and from all `others`, or why there is none. */
function walked(
  next: () => number,
  from: ComboData,
  aim: Ranked,
  others: readonly ComboData[] = [from],
): Judged | { no: string } {
  const wanted = between(next, SHAPES[aim].moves);
  const first = explored(gameOf(hallOf(from)));
  let at = first && failOf({ data: from, found: first }, aim, others);
  if (!first || !at) return { no: "no room to begin with" };
  let now = from;
  let like = 1;
  let off = Math.abs(first.moves - wanted);
  let hidden = hiddenAtStart(from, aim);
  for (let n = 0; n < SHAPES[aim].steps; n++) {
    let data: ComboData | null = now;
    for (let k = between(next, SHAPES[aim].changes); k > 0 && data; k--) {
      data = changed(next, data);
    }
    if (!data || levelProblem(data) !== undefined) continue;
    // It hardly ever turns back to where it began.
    const near = likeness(from, data);
    if (near > like && next() >= BACK) continue;
    const dark = hiddenAtStart(data, aim);
    if (dark > hidden) continue;
    const far = Math.max(SLACK, off);
    const found = explored(
      gameOf(hallOf(data)),
      [wanted - far, wanted + far],
      mechanicsOf(data),
    );
    if (!found || (aim === "easy" && found.lost > 0)) continue;
    const judged = { data, found };

    const fail = failOf(judged, aim, others);
    if (!fail) return judged;
    if (fail.check < at.check) continue;
    if (fail.check === at.check && fail.by > at.by) continue;
    [now, hidden, like, at] = [data, dark, near, fail];
    off = Math.abs(found.moves - wanted);
  }
  return { no: CHECKS[at.check]?.no ?? "" };
}

/** A generator, and the rooms of each prompt: those it was told and its own. */
function comboGenerator(): Generator {
  const rooms = new Map<string, ComboData[]>();
  const keep = (kind: string, room: ComboData) =>
    rooms.set(kind, [...(rooms.get(kind) ?? []), room]);
  /** How many rooms each prompt has got besides its hand-made one. */
  const countOf = (kind: string) => (rooms.get(kind)?.length ?? 1) - 1;
  return {
    known(data) {
      keep(kindOf(data as ComboData), data as ComboData);
    },
    make(next, aim) {
      const kinds = Object.keys(PROMPTS[aim]).filter(
        (kind) => countOf(kind) < MOST,
      );
      if (kinds.length === 0) return { no: "prompts full" };
      const kind = kinds[between(next, [0, kinds.length - 1])] ?? "";
      const others = rooms.get(kind) ?? [];
      const first = others[0];
      if (!first) return { no: "no room to begin with" };
      // It begins in a turn that can be followed as told, and stays in it.
      const turns = turnsOf(first)
        .map((turn) => lying(first, turn))
        .filter((lies) => isInSight(lies, aim) && isAsTold(lies));
      const from = turns[between(next, [0, turns.length - 1])] ?? first;
      const room = walked(next, from, aim, others);
      if ("no" in room) return room;
      const { data, found } = room;
      const likest = Math.max(...others.map((other) => likeness(other, data)));
      keep(kind, data);
      return {
        data,
        effort: effortFrom(data, found),
        prompt: PROMPTS[aim][kind],
        facts: {
          "longer side": Math.max(
            data.ground.length,
            data.ground[0]?.length ?? 0,
          ),
          mechanics: mechanicsOf(data).length,
          moves: found.moves,
          uses: found.uses,
          "cells never come to": unusedIn(found),
          "percent as in the most alike room": Math.round(100 * likest),
          positions: found.positions,
          "lost positions": found.lost,
        },
      };
    },
    same(data) {
      const room = data as ComboData;
      const isUsed =
        levelProblem(data) === undefined
          ? explored(gameOf(hallOf(room)))?.isUsed
          : undefined;
      const w = room.ground[0]?.length ?? 0;
      // Where nobody ever comes, no height counts.
      const ground = room.ground.map((row, y) =>
        [...row].map((z, x) => (isUsed?.[y * w + x] === 0 ? "#" : z)).join(""),
      );
      const texts = turnsOf(room).map((turn) => {
        const { rails = [], ...rest } = lying({ ...room, ground }, turn);
        return canonical({ ...rest, rails: rails.map(canonical).sort() });
      });
      return texts.sort((a, b) => (a < b ? -1 : 1))[0] as string;
    },
    effortOf,
  };
}

export const maker = comboGenerator;
