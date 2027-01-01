// Makes boards of Shapes: pieces are grown side by side on a small grid, their
// union is the outline, and then some of them are turned away.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  type Cell,
  cellsOf,
  likeness,
  turned,
  turnsOf,
} from "../../src/core/pieces.ts";
import { direct, type PatchData } from "../../src/core/types/patch.ts";
import { BUDGET, complete } from "../../src/core/types/patch-solve.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  pieces: Range;
  /** Cells of a piece. */
  cells: Range;
  /** The outline's most columns and rows. */
  side: number;
  /** Pieces that have to be turned, for a board of `n` pieces. */
  turned(n: number): Range;
  /** The highest effort, so that the aim above starts higher. */
  most: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    pieces: [3, 4],
    cells: [3, 5],
    side: 5,
    turned: () => [0, 0],
    most: 650,
  },
  medium: {
    pieces: [5, 6],
    cells: [3, 5],
    side: 6,
    turned: () => [1, 2],
    most: 1_250,
  },
  hard: {
    pieces: [6, 7],
    cells: [4, 6],
    side: 6,
    // Most of them.
    turned: (n) => [Math.floor(n / 2) + 1, n],
    most: 9_999,
  },
};

/** A piece's most columns and rows. */
const SPAN = 4;

const NEXT = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** The picture of the cells, moved to the top left corner. */
function picture(cells: readonly Cell[]): string[] {
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const on = new Set(cells.map(([x, y]) => `${x - left},${y - top}`));
  return Array.from({ length: Math.max(...ys) - top + 1 }, (_, y) =>
    Array.from({ length: Math.max(...xs) - left + 1 }, (_, x) =>
      on.has(`${x},${y}`) ? "#" : ".",
    ).join(""),
  );
}

const span = (values: number[]) =>
  Math.max(...values) - Math.min(...values) + 1;

/**
 * One piece of `size` cells on the bare cells of a `side` by `side` grid, beside
 * what lies there already; null when it got stuck.
 */
function grown(
  draw: (most: number) => number,
  side: number,
  taken: ReadonlySet<string>,
  size: number,
): Cell[] | null {
  const free = ([x, y]: Cell) =>
    x >= 0 && y >= 0 && x < side && y < side && !taken.has(`${x},${y}`);
  const beside = (cells: readonly Cell[]) =>
    cells.flatMap(([x, y]) =>
      NEXT.map(([dx, dy]): Cell => [x + dx, y + dy]).filter(free),
    );
  const all = [...taken].map(
    (c) => c.split(",").map(Number) as [number, number],
  );
  const starts: Cell[] = all.length
    ? beside(all)
    : [[draw(side - 1), draw(side - 1)]];
  if (starts.length === 0) return null;
  const piece = [starts[draw(starts.length - 1)]];
  while (piece.length < size) {
    const own = new Set(piece.map(String));
    const next = beside(piece).filter(
      (c) =>
        !own.has(String(c)) &&
        span([...piece, c].map(([x]) => x)) <= SPAN &&
        span([...piece, c].map(([, y]) => y)) <= SPAN,
    );
    if (next.length === 0) return null;
    piece.push(next[draw(next.length - 1)]);
  }
  return piece;
}

/** Whether an empty cell of the picture is shut in, with no way out by sides. */
function holed(rows: readonly string[]): boolean {
  const [w, h] = [rows[0].length, rows.length];
  /** The empty cells that are reached from a ring around the picture. */
  const out = new Set<string>();
  const list: Cell[] = [[-1, -1]];
  for (let c = list.pop(); c; c = list.pop()) {
    const [x, y] = c;
    const outside = x < -1 || y < -1 || x > w || y > h;
    if (outside || rows[y]?.[x] === "#" || out.has(`${x},${y}`)) continue;
    out.add(`${x},${y}`);
    for (const [dx, dy] of NEXT) list.push([x + dx, y + dy]);
  }
  return out.size + cellsOf(rows).length < (w + 2) * (h + 2);
}

/** The fewest pieces that have to be turned to fill the outline. */
function mustTurn(d: PatchData): number {
  const kinds = d.pieces.map(turnsOf);
  const order = cellsOf(d.rows);
  const bare = new Set(order.map(String));
  const used = d.pieces.map(() => false);
  let best = d.pieces.length + 1;
  const go = (count: number) => {
    if (count >= best) return;
    const spot = order.find((c) => bare.has(String(c)));
    if (!spot) {
      best = count;
      return;
    }
    const tried = new Set<string>();
    for (const [k, turns] of kinds.entries()) {
      // Pieces drawn the same way change places for nothing.
      const drawn = d.pieces[k].join("/");
      if (used[k] || tried.has(drawn)) continue;
      tried.add(drawn);
      for (const o of turns) {
        const x = spot[0] - o.at[0];
        const y = spot[1] - o.at[1];
        const on = o.cells.map(([cx, cy]) => `${cx + x},${cy + y}`);
        if (!on.every((c) => bare.has(c))) continue;
        for (const c of on) bare.delete(c);
        used[k] = true;
        go(count + (o.rot === 0 ? 0 : 1));
        used[k] = false;
        for (const c of on) bare.add(c);
      }
    }
  };
  go(0);
  return best;
}

/** The steps that the type's own solver takes, or null when they run out. */
function stepsOf(d: PatchData): number | null {
  const steps = { left: BUDGET };
  return Array.isArray(complete(d, [], steps)) ? BUDGET - steps.left : null;
}

const effortFrom = (d: PatchData, turns: number, steps: number): number =>
  100 * d.pieces.length + 150 * turns + Math.round(100 * Math.log10(1 + steps));

function effortOf(data: unknown): number {
  const d = data as PatchData;
  return effortFrom(d, mustTurn(d), stepsOf(d) ?? BUDGET);
}

export function maker(): Generator {
  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const draw = (most: number) => Math.floor(next() * (most + 1));
      const between = ([least, most]: Range) => least + draw(most - least);
      const shuffled = shuffler(next);
      const count = between(shape.pieces);

      const taken = new Set<string>();
      const parts: Cell[][] = [];
      for (let k = 0; k < count; k++) {
        const part = grown(draw, shape.side, taken, between(shape.cells));
        if (!part) return { no: "no room for a piece" };
        parts.push(part);
        for (const c of part) taken.add(String(c));
      }
      const rows = picture(parts.flat());
      if (holed(rows)) return { no: "a hole in the outline" };
      const solved = parts.map(picture);
      // Alike pieces make a board look plainer than it is.
      if (new Set(solved.map(likeness)).size < count) {
        return { no: "two pieces alike" };
      }

      const [least, most] = shape.turned(count);
      const away = between([least, Math.min(most, count)]);
      const turnable = shuffled(
        solved.flatMap((p, k) => (turnsOf(p).length > 1 ? [k] : [])),
      ).slice(0, away);
      if (turnable.length < away) return { no: "too few pieces to turn" };
      const pieces = solved.map((p, k) =>
        turnable.includes(k)
          ? turned(p, turnsOf(p)[1 + draw(turnsOf(p).length - 2)].rot)
          : p,
      );

      const data: PatchData = { rows, pieces: shuffled(pieces) };
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      const turns = mustTurn(data);
      if (turns < least || turns > most) return { no: "turns" };
      const steps = stepsOf(data);
      if (steps === null) return { no: "no solution in the budget" };
      const effort = effortFrom(data, turns, steps);
      if (effort > shape.most) return { no: "too much search" };
      return {
        data,
        effort,
        facts: {
          pieces: count,
          "pieces to turn": turns,
          "cells of the outline": taken.size,
          columns: rows[0].length,
          rows: rows.length,
          "solver steps": steps,
        },
      };
    },
    same(data) {
      const { rows, pieces } = data as PatchData;
      const texts = TURNS.map((turn) =>
        canonical({
          rows: turnRows(rows, turn),
          // A piece can be turned in play, so how it lies does not count.
          pieces: pieces
            .map((p) => {
              const q = turnRows(p, turn);
              return [0, 1, 2, 3].map((r) => turned(q, r).join("/")).sort()[0];
            })
            .sort(),
        }),
      );
      return texts.sort()[0];
    },
    effortOf,
  };
}
