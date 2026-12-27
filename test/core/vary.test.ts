import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readLevelFiles, stamp } from "../../scripts/level-files.ts";
import { random } from "../../src/core/economy/daily.ts";
import type { Level } from "../../src/core/level.ts";
import { type PieceSet, type Placed, turned } from "../../src/core/pieces.ts";
import { type Rect, rectOf } from "../../src/core/rect.ts";
import { levelType, registry, type TypeName } from "../../src/core/registry.ts";
import type { ScalesData, Spot } from "../../src/core/types/scales-sim.ts";
import {
  lookOf,
  mirrors,
  type Shuffled,
  shuffler,
  TURNS,
  type Turn,
  turnCell,
  turnRows,
  variantOf,
  varies,
} from "../../src/core/vary.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const levels = stamp(
  readLevelFiles(ROOT).map((l) => l.file),
  "2026-12-24",
);

type Size = { w: number; h: number };
type Pair = [x: number, y: number];

const pairs = (list: Pair[], { w, h }: Size, turn: Turn): Pair[] =>
  list.map(([x, y]) => {
    const to = turnCell({ x, y }, w, h, turn);
    return [to.x, to.y];
  });

const each = (rows: string[], change: (c: string) => string) =>
  rows.map((row) => [...row].map(change).join(""));

/** The cells around the middle one of a 3 x 3 board, by their direction. */
const AROUND = [
  { dir: "U", x: 1, y: 0 },
  { dir: "R", x: 2, y: 1 },
  { dir: "D", x: 1, y: 2 },
  { dir: "L", x: 0, y: 1 },
];

/** Where a direction, as its place in AROUND, points after the turn. */
function turnDir(k: number, turn: Turn): number {
  const to = turnCell(AROUND[k], 3, 3, turn);
  return AROUND.findIndex((c) => c.x === to.x && c.y === to.y);
}

/** A method's type, so that each type can name its own data and solution. */
type Carry = {
  carry(
    data: unknown,
    solution: unknown,
    turn: Turn,
    shuffled: Shuffled,
  ): unknown;
}["carry"];

const moves: Carry = (_: unknown, s: { moves: string }, turn) => ({
  moves: each([s.moves], (c) => {
    const k = AROUND.findIndex(({ dir }) => dir === c);
    return AROUND[turnDir(k, turn)].dir;
  })[0],
});

/** Pieces laid on a w x h board. */
function placed(
  { w, h }: Size,
  pieces: PieceSet["pieces"],
  { place }: { place: Placed[] },
  turn: Turn,
  shuffled: Shuffled,
) {
  const laid = place.map(({ rot, x, y }, k) => {
    const box = turned(pieces[k], rot);
    const end = { x: x + box[0].length - 1, y: y + box.length - 1 };
    const to = rectOf(
      turnCell({ x, y }, w, h, turn),
      turnCell(end, w, h, turn),
    );
    // In a mirror, a quarter turn goes the other way round.
    return { rot: mirrors(turn) ? (4 - rot) % 4 : rot, x: to.x, y: to.y };
  });
  return { place: shuffled(laid) };
}

/**
 * A solution of the original as one of its variant, by the rules of the game
 * and never by the type's `vary`. `shuffled` deals what `vary` got: a type
 * whose solutions hold what it relabels calls it in the same order.
 */
const carry: Partial<Record<TypeName, Carry>> = {
  trail: (d: Size, s: { path: Pair[] }, turn) => ({
    path: pairs(s.path, d, turn),
  }),
  gems: ({ n }: { n: number }, s: { gems: Pair[] }, turn) => ({
    gems: pairs(s.gems, { w: n, h: n }, turn),
  }),
  lights: (d: Size, s: { taps: Pair[] }, turn) => ({
    taps: pairs(s.taps, d, turn),
  }),
  maze: moves,
  push: moves,
  nonogram: (_: unknown, s: { grid: string[] }, turn) => ({
    grid: turnRows(s.grid, turn),
  }),
  balance: (_: unknown, s: { grid: string[] }, turn, shuffled) => {
    const symbols = shuffled(["0", "1"]);
    return { grid: each(turnRows(s.grid, turn), (c) => symbols[Number(c)]) };
  },
  latin: ({ n }: { n: number }, s: { grid: string[] }, turn, shuffled) => {
    const [reversed] = shuffled([false, true]);
    const recount = (c: string) => (reversed ? String(n + 1 - Number(c)) : c);
    return { grid: each(turnRows(s.grid, turn), recount) };
  },
  blocks: ({ w, h }: Size, s: { rects: Rect[] }, turn) => ({
    rects: s.rects.map((r) => {
      const end = { x: r.x + r.w - 1, y: r.y + r.h - 1 };
      return rectOf(turnCell(r, w, h, turn), turnCell(end, w, h, turn));
    }),
  }),
  // A transpose makes the lines across the lines down.
  fence: (_: unknown, { h, v }: { h: string[]; v: string[] }, turn) => ({
    h: turnRows(turn & 1 ? v : h, turn),
    v: turnRows(turn & 1 ? h : v, turn),
  }),
  // Bit k of a tile is its side k: up, right, down, left, as in AROUND.
  pipes: (_: unknown, s: { rows: string[] }, turn) => ({
    rows: each(turnRows(s.rows, turn), (tile) => {
      const open = [0, 1, 2, 3].filter(
        (k) => Number.parseInt(tile, 16) & (1 << k),
      );
      return open.reduce((t, k) => t | (1 << turnDir(k, turn)), 0).toString(16);
    }),
  }),
  sudoku6: (_: unknown, s: { grid: string[] }, turn, shuffled) => {
    const digits = shuffled([..."123456"]);
    return { grid: each(turnRows(s.grid, turn), (c) => digits[Number(c) - 1]) };
  },
  // The dots keep their numbers.
  stroke: (_: unknown, s: { walk: number[] }) => s,
  // On its side, the goal counts down the columns of the original.
  slide: ({ rows }: { rows: number[][] }, s: { moves: number[] }, turn) => {
    const columns = rows[0].flatMap((_, x) =>
      rows.map((row, y) => y * row.length + x + 1),
    );
    return {
      moves: turn ? s.moves.map((v) => columns.indexOf(v) + 1) : s.moves,
    };
  },
  patch: ({ rows, pieces }: PieceSet, s: { place: Placed[] }, turn, shuffled) =>
    placed({ w: rows[0].length, h: rows.length }, pieces, s, turn, shuffled),
  mirror: (
    d: Size & { pieces: string[][] },
    s: { place: Placed[] },
    turn,
    shuffled,
  ) => placed(d, d.pieces, s, turn, shuffled),
  scales: ({ scales }: ScalesData, s: { place: Spot[] }, turn, shuffled) => {
    const order = shuffled([...scales.keys()]);
    const other = { L: "R", R: "L" };
    return {
      place: shuffled(s.place).map(({ scale, pan }) => ({
        scale: order.indexOf(scale),
        pan: turn ? other[pan] : pan,
      })),
    };
  },
  river: (_: unknown, s: { trips: string[][] }, _turn, shuffled) => {
    const people = ["man", "woman", "child"];
    const others = ["wolf", "dog", "cat", "goat", "cabbage"];
    const names = [...people, ...others];
    const now = [...shuffled(people), ...shuffled(others)];
    return {
      trips: s.trips.map((trip) => trip.map((k) => now[names.indexOf(k)])),
    };
  },
  // A command is a color or none, then what to do.
  robot: (_: unknown, s: { program: string[][] }, turn, shuffled) => {
    const [r, g, b] = shuffled(["r", "g", "b"]);
    const [L, R] = mirrors(turn) ? ["R", "L"] : ["L", "R"];
    const now: Record<string, string> = { r, g, b, L, R };
    return { program: s.program.map((code) => each(code, (c) => now[c] ?? c)) };
  },
  // A turned building has as many cubes as before.
  cubes: (_: unknown, s: { numbers: number[] }, _turn, shuffled) => ({
    numbers: shuffled(s.numbers),
  }),
  // The questions change places first, then the six options of each.
  matrix: (_: unknown, s: { picks: number[] }, _turn, shuffled) => ({
    picks: shuffled(s.picks).map((pick) =>
      shuffled([0, 1, 2, 3, 4, 5]).indexOf(pick),
    ),
  }),
};

/** How well a 3D board can be seen, from the best to the worst. */
const VIEWS = ["home", "turned", "lost", "never"] as const;

const types = (Object.keys(registry) as TypeName[]).filter(
  (type) => levelType(type)?.exam,
);

describe("variants", () => {
  it.each(types)(
    "%s: each one is the same puzzle with another look",
    (type) => {
      const core = levelType(type);
      const carried = carry[type];
      if (!core?.exam || !carried)
        throw new Error(`${type}: no carry function`);
      const { exam } = core;

      for (const level of levels.filter((l) => l.type === type)) {
        const { data, id } = level;
        const own = lookOf(exam, data);
        const solution = core.solution(data);
        expect(solution, id).not.toBeNull();
        const unique = core.unique?.(data);
        const direct = core.direct?.(data);
        const view = core.seen?.(data);
        const other = varies(exam, level);

        for (const turn of exam.turns?.(data) ?? TURNS)
          for (const seed of [1, 2, 3]) {
            const at = `${id}, turn ${turn}, seed ${seed}`;
            // Afresh for each caller: they must all be dealt the same.
            const deal = () => shuffler(random(`${id}:${turn}:${seed}`));
            const variant = exam.vary(data, turn, deal());
            const verify = (s: unknown) =>
              core.verify({ ...level, data: variant }, s);

            expect(exam.vary(data, turn, deal()), at).toEqual(variant);
            expect(core.schema.safeParse(variant).error, at).toBeUndefined();
            expect(
              verify(carried(data, solution, turn, deal())),
              `${at}: the original's solution, carried over`,
            ).toEqual({ ok: true });
            expect(
              verify(core.solution(variant)),
              `${at}: its solution`,
            ).toEqual({ ok: true });
            expect(core.unique?.(variant), `${at}: unique`).toBe(unique);
            expect(core.direct?.(variant), `${at}: direct`).toBe(direct);
            if (view)
              expect(
                VIEWS.slice(0, VIEWS.indexOf(view) + 1),
                `${at}: as easy to see`,
              ).toContain(core.seen?.(variant));
            if (!other) expect(lookOf(exam, variant), `${at}: look`).toBe(own);
          }

        if (!other) continue;
        for (let seed = 1; seed <= 50; seed++) {
          const at = `${id}, variantOf seed ${seed}`;
          const variant = variantOf(exam, level, `${seed}`);
          expect(lookOf(exam, variant.data), at).not.toBe(own);
          expect(variantOf(exam, level, `${seed}`), at).toEqual(variant);
        }
      }
    },
  );
});

it("a maze with a clock stays out of the test, but keeps its clock", () => {
  const exam = levelType("maze")?.exam;
  if (!exam) throw new Error("no exam");
  const data = { rows: ["S.1E", "2..."], clock: [{ until: 1 }, { set: 0 }] };
  const level = { type: "maze", data } as unknown as Level;
  expect(exam.turns?.(data)).toEqual([]);
  expect(varies(exam, level)).toBe(false);
  expect(exam.vary(data, 2, shuffler(random("clock")))).toEqual({
    rows: ["E1.S", "...2"],
    clock: data.clock,
  });
});
