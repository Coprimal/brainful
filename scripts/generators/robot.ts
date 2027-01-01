// Makes boards of Robot from a program drawn at random: it runs on an open
// floor, and what it walks over becomes the floor, with a star at its end. No
// solver says what else would work, so all shorter and plainer programs are
// tried: the floor has to ask for what the aim is about.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { exam, type RobotData } from "../../src/core/types/robot.ts";
import {
  COLORS,
  DIRS,
  type Dir,
  floorAt,
  hasStar,
  MAX_SIDE,
  run,
  turned,
} from "../../src/core/types/robot-sim.ts";
import { TURNS } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Range } from "./room-kit.ts";

/** No board is larger than this, in either direction. */
const MOST_SIDES = [7, 6] as const;

const EASY = {
  commands: [4, 6],
  /** Cells of the floor beside the way. */
  beside: [0, 3],
} satisfies Record<string, Range>;
const MEDIUM = {
  main: [3, 5],
  part: [3, 5],
} satisfies Record<string, Range>;
const MEDIUM_CELLS = 6;
const HARD = {
  /** The commands of a program with one row, and of one with two. */
  one: [4, 6],
  two: [6, 8],
  cells: [14, 24],
} satisfies Record<string, Range>;

/** How often a cell on the way has a star; its end always has one. */
const STARS = 0.35;
/** How often a cell of a hard board has the first color. */
const MAIN_COLOR = 0.55;

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

// ---- programs --------------------------------------------------------------

/** When a slot acts: always, or on the color with this index. */
const ALWAYS = 1;
const onColor = (i: number) => 2 << i;
const ON_ANY = COLORS.reduce((all, _, i) => all | onColor(i), ALWAYS);

/** A program that wins, as far as its run had to read it. */
type Winner = {
  commands: number;
  /** A row was run more than once. */
  repeats: boolean;
  /** A row was run again before it was done. */
  loops: boolean;
};

type Slot = {
  /** What is still open of when it acts, as a mask. */
  when: number;
  /** Unknown while it was only skipped. */
  does?: string;
};
type Frame = { row: number; next: number; entry: string; under?: Frame };
type At = {
  x: number;
  y: number;
  dir: Dir;
  taken: number;
  top?: Frame;
  repeats: boolean;
  loops: boolean;
};

const MOVES: Readonly<Record<Dir, readonly [x: number, y: number]>> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};

/**
 * Whether `isBad` holds for a program of at most `most` commands that fits the
 * slots and wins. All of them are tried: a slot is filled when the run first
 * reads it, so what never gets there is not told apart. `when` are the
 * conditions a slot may have, `calls` whether it may run a row.
 */
function someProgram(
  { rows, start, slots }: Omit<RobotData, "solution">,
  { most, when, calls }: { most: number; when: number; calls: boolean },
  isBad: (winner: Winner) => boolean,
): boolean {
  const stars = new Map<string, number>();
  for (const [y, row] of rows.entries())
    for (const x of [...row].keys())
      if (hasStar(rows, x, y)) stars.set(`${x} ${y}`, 1 << stars.size);
  const all = (1 << stars.size) - 1;
  const names = [
    "F",
    "L",
    "R",
    ...(calls ? slots.map((_, i) => `${i + 1}`) : []),
  ];
  const program: Slot[][] = slots.map(() => []);
  const closed = slots.map(() => false);
  const runs = slots.map(() => 0);
  let commands = 0;

  const enter = (at: At, row: number): At | null => {
    const entry = `${row} ${at.x} ${at.y} ${at.dir} ${at.taken}`;
    let loops = at.loops;
    for (let frame = at.top; frame; frame = frame.under) {
      if (frame.entry === entry) return null; // for ever
      if (frame.row === row) loops = true;
    }
    return { ...at, loops, top: { row, next: 0, entry, under: at.top } };
  };

  /** Goes on with the slot read last. */
  const act = (at: At, top: Frame, does: string): boolean => {
    const on = { ...at, top: { ...top, next: top.next + 1 } };
    if (does === "L" || does === "R")
      return go({ ...on, dir: turned(at.dir, does === "L" ? 3 : 1) });
    if (does === "F") {
      const [x, y] = [at.x + MOVES[at.dir][0], at.y + MOVES[at.dir][1]];
      if (!floorAt(rows, x, y)) return false;
      const taken = at.taken | (stars.get(`${x} ${y}`) ?? 0);
      if (taken === all)
        return isBad({ commands, repeats: at.repeats, loops: at.loops });
      return go({ ...on, x, y, taken });
    }
    const row = Number(does) - 1;
    const inside = enter(on, row);
    if (!inside) return false;
    runs[row]++;
    const bad = go({ ...inside, repeats: at.repeats || runs[row] > 1 });
    runs[row]--;
    return bad;
  };

  /** Two turns that undo each other, or the same turn the longer way. */
  const isIdle = (row: readonly Slot[], i: number, does: string): boolean => {
    if (when !== ALWAYS || i === 0 || !/[LR]/.test(does)) return false;
    const [last, before] = [row[i - 1].does, row[i - 2]?.does];
    return does === "L"
      ? last === "R" || (last === "L" && before === "L")
      : last === "L" || last === "R";
  };

  const go = (at: At): boolean => {
    const { top } = at;
    if (!top) return false; // stopped
    const row = program[top.row];
    const slot = row[top.next];
    const isNew = slot === undefined;
    if (isNew && !closed[top.row]) {
      closed[top.row] = true;
      if (go({ ...at, top: top.under })) return true;
      closed[top.row] = false;
    } else if (isNew) return go({ ...at, top: top.under });
    if (isNew && (row.length >= slots[top.row] || commands >= most))
      return false;
    const open = slot ?? { when };
    const color = floorAt(rows, at.x, at.y);
    const acting = ALWAYS | onColor(COLORS.indexOf(color ?? "r"));
    if (isNew) commands++;
    const known = open.does;
    let bad = false;
    if (open.when & acting) {
      for (const does of known ? [known] : names) {
        if (isNew && isIdle(row, top.next, does)) continue;
        row[top.next] = { when: open.when & acting, does };
        bad = act(at, top, does);
        if (bad) break;
      }
    }
    if (!bad && open.when & ~acting) {
      row[top.next] = { when: open.when & ~acting, does: known };
      bad = go({ ...at, top: { ...top, next: top.next + 1 } });
    }
    if (isNew) {
      commands--;
      row.length = top.next;
    } else row[top.next] = open;
    return bad;
  };

  runs[0] = 1;
  const first = enter({ ...start, taken: 0, repeats: false, loops: false }, 0);
  return first !== null && go(first);
}

// ---- effort ----------------------------------------------------------------

/** What a program is made of. */
function partsOf(program: RobotData["solution"]) {
  const all = program.flat().filter((command) => command !== "");
  const called = new Set(
    all.map((c) => c.at(-1)).filter((c) => /\d/.test(c ?? "")),
  );
  const colors = new Set(all.filter((c) => c.length > 1).map((c) => c[0]));
  const itself = program.some((row, i) =>
    row.some((c) => c.endsWith(String(i + 1))),
  );
  return {
    commands: all.length,
    called: called.size,
    colors: colors.size,
    itself: Number(itself),
  };
}

function effortOf(data: unknown): number {
  const { commands, called, colors, itself } = partsOf(
    (data as RobotData).solution,
  );
  return 100 * commands + 400 * called + 150 * colors + 800 * itself;
}

// ---- boards ----------------------------------------------------------------

const ORDERS = COLORS.flatMap((a) =>
  COLORS.filter((b) => b !== a).map((b) => [
    a,
    b,
    COLORS.find((c) => c !== a && c !== b) as string,
  ]),
);

/** The least look over the turns, their mirrors and the names of the colors. */
const same = (data: unknown): string =>
  TURNS.flatMap((turn) =>
    ORDERS.map((order) =>
      (exam.look ?? canonical)(
        exam.vary(data, turn, <T>() => order as unknown as T[]),
      ),
    ),
  ).sort((a, b) => (a < b ? -1 : 1))[0];

/** A cell in the corner, for a star that no way gets to. */
const NOWHERE = { x: 0, y: 0 };

type Cell = { x: number; y: number };
/** What a program walks over on an open floor. */
type Way = Omit<RobotData, "solution"> & {
  /** Each cell once; the start is the first, and the run may end on the last. */
  cells: Cell[];
  outcome: ReturnType<typeof run>["outcome"];
};

/** The first `most` cells that the program comes to, on a floor of `paint`. */
function wayOf(
  next: () => number,
  solution: string[][],
  paint: () => string,
  most = Number.POSITIVE_INFINITY,
): Way {
  const open = Array.from({ length: MAX_SIDE }, () =>
    Array.from({ length: MAX_SIDE }, paint),
  );
  open[NOWHERE.y][NOWHERE.x] = "B";
  const rows = open.map((row) => row.join(""));
  const middle = MAX_SIDE >> 1;
  const start = { x: middle, y: middle, dir: pick(next, DIRS) };
  const slots = solution.map((row) => row.length);
  const { outcome, steps } = run({ rows, start, slots, solution }, solution);
  if (outcome === "crashed") steps.pop();
  const cells = cellsOf([start, ...steps]).slice(0, most);
  return { rows, start, slots, cells, outcome };
}

/** The cells of a list, each once. */
const cellsOf = (list: readonly Cell[]): Cell[] => [
  ...new Map(list.map(({ x, y }) => [`${x} ${y}`, { x, y }])).values(),
];

/**
 * The board whose floor are the cells of the way and those `beside` it, cut to
 * its size, with a star on the last one of the way and some others of it; null
 * when it is too large.
 */
function boardOf(
  next: () => number,
  { rows, start, slots, cells }: Way,
  solution: string[][],
  beside: readonly Cell[] = [],
): RobotData | null {
  const floor = [...cells, ...beside];
  const xs = floor.map(({ x }) => x);
  const ys = floor.map(({ y }) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - left + 1, Math.max(...ys) - top + 1];
  const [long, short] = MOST_SIDES;
  if (Math.max(w, h) > long || Math.min(w, h) > short) return null;
  const map = Array.from({ length: h }, () => Array<string>(w).fill("."));
  for (const { x, y } of floor) map[y - top][x - left] = rows[y][x];
  for (const [i, { x, y }] of cells.entries()) {
    if (i === cells.length - 1 || (i > 0 && next() < STARS))
      map[y - top][x - left] = rows[y][x].toUpperCase();
  }
  return {
    rows: map.map((row) => row.join("")),
    start: { ...start, x: start.x - left, y: start.y - top },
    slots,
    solution,
  };
}

type Drawn = { data: RobotData } | { no: string };

function easy(next: () => number): Drawn {
  const solution = [
    Array.from({ length: between(next, EASY.commands) }, () =>
      pick(next, ["F", "F", "L", "R"]),
    ),
  ];
  const text = solution[0].join("");
  if (!/[LR]/.test(text)) return { no: "no turn" };
  if (/[LR]{2}/.test(text)) return { no: "two turns at once" };
  const color = pick(next, COLORS);
  const way = wayOf(next, solution, () => color);
  const beside: Cell[] = [];
  for (let n = between(next, EASY.beside); n > 0; n--) {
    const { x, y } = pick(next, way.cells);
    const [dx, dy] = MOVES[pick(next, DIRS)];
    beside.push({ x: x + dx, y: y + dy });
  }
  const isNew = ({ x, y }: Cell) =>
    !way.cells.some((cell) => cell.x === x && cell.y === y) &&
    floorAt(way.rows, x, y) !== null;
  const data = boardOf(next, way, solution, beside.filter(isNew));
  if (!data) return { no: "too large" };
  // Each command is the only one that can stand there.
  const { length } = solution[0];
  let ways = 0;
  return someProgram(
    data,
    { most: length, when: ALWAYS, calls: false },
    ({ commands }) => commands < length || ++ways > 1,
  )
    ? { no: "not forced" }
    : { data };
}

function medium(next: () => number): Drawn {
  const main = Array.from({ length: between(next, MEDIUM.main) }, () =>
    pick(next, ["2", "2", "F", "L", "R"]),
  );
  const part = Array.from({ length: between(next, MEDIUM.part) }, () =>
    pick(next, ["F", "F", "L", "R"]),
  );
  if (main.filter((command) => command === "2").length < 2)
    return { no: "nothing repeats" };
  if (!/[LR]/.test(part.join(""))) return { no: "no turn" };
  const solution = [main, part];
  const color = pick(next, COLORS);
  const way = wayOf(next, solution, () => color);
  if (way.outcome !== "stopped") return { no: "too large" };
  if (way.cells.length < MEDIUM_CELLS) return { no: "too short" };
  const data = boardOf(next, way, solution);
  if (!data) return { no: "too large" };
  const { commands } = partsOf(solution);
  // A part that runs itself is another way to say the same, unless it is less
  // than the part that repeats.
  const isTrick = (winner: Winner) =>
    !winner.repeats ||
    winner.commands < (winner.loops ? part.length + 2 : commands);
  return someProgram(
    data,
    { most: commands, when: ALWAYS, calls: true },
    isTrick,
  )
    ? { no: "a shorter or plain program" }
    : { data };
}

/** A program whose first row runs itself, with colors. */
function looping(next: () => number): string[][] {
  const colored = () =>
    pick(next, COLORS) + pick(next, ["L", "R", "L", "R", "F"]);
  if (next() < 0.5) {
    const middle = Array.from({ length: between(next, HARD.one) - 2 }, () =>
      next() < 0.8 ? colored() : pick(next, ["F", "L", "R"]),
    );
    return [["F", ...middle, "1"]];
  }
  const length = between(next, HARD.two);
  const part = Array.from({ length: between(next, [2, 3]) }, () =>
    pick(next, ["F", "L", "R"]),
  );
  const middle = Array.from({ length: length - part.length - 3 }, colored);
  const call = `${pick(next, COLORS)}2`;
  const at = between(next, [0, middle.length]);
  return [["F", ...middle.slice(0, at), call, ...middle.slice(at), "1"], part];
}

function hard(next: () => number): Drawn {
  const solution = looping(next);
  const { commands, colors } = partsOf(solution);
  if (colors < 2) return { no: "one color" };
  const paint = () =>
    next() < MAIN_COLOR ? COLORS[0] : pick(next, COLORS.slice(1));
  const most = between(next, HARD.cells);
  const way = wayOf(next, solution, paint, most);
  if (way.cells.length < HARD.cells[0]) return { no: "too short" };
  const data = boardOf(next, way, solution);
  if (!data) return { no: "too large" };
  if (run(data, solution).outcome !== "solved") return { no: "does not win" };
  const isNeeded = solution.every((row, y) =>
    row.every((command, x) => {
      if (command.length === 1) return true;
      const without = solution.map((code) => [...code]);
      without[y][x] = command.slice(1);
      return run(data, without).outcome !== "solved";
    }),
  );
  if (!isNeeded) return { no: "a color decides nothing" };
  if (
    someProgram(data, { most: commands, when: ALWAYS, calls: true }, () => true)
  )
    return { no: "a program without colors" };
  const shorter = { most: commands - 1, when: ON_ANY, calls: true };
  return someProgram(data, shorter, () => true)
    ? { no: "a shorter program" }
    : { data };
}

const RECIPES: Readonly<Record<Ranked, (next: () => number) => Drawn>> = {
  easy,
  medium,
  hard,
};

export const maker = (): Generator => ({
  make(next, aim) {
    const drawn = RECIPES[aim](next);
    if ("no" in drawn) return drawn;
    const { data } = drawn;
    const { called, itself, ...parts } = partsOf(data.solution);
    const floor = data.rows.join("").replaceAll(".", "");
    return {
      data,
      effort: effortOf(data),
      facts: {
        rows: data.slots.length,
        ...parts,
        "rows called": called,
        "rows that run themselves": itself,
        cells: floor.length,
        stars: floor.replace(/[rgb]/g, "").length,
      },
    };
  },
  same,
  effortOf,
});
