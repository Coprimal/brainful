// Makes rounds of Missing Picture: a rule is drawn for each thing that changes,
// the grid follows from it, and the type's own solver must read the same rules
// back with one answer. Among the six pictures to pick from, each value of a
// thing shows as often as the others, so counting them does not give the answer
// away; nor does looking for the one the grid does not hold yet, or for a value
// the grid never shows. No grid comes twice with the same answer in a batch.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  type Figure,
  keyOf,
  type MatrixData,
  type Picture,
  type Question,
  RANGES,
  SHAPES,
  type Shape,
} from "../../src/core/types/matrix-sim.ts";
import {
  direct,
  fits,
  KINDS,
  type Kind,
  type Prop,
  rulesOf,
} from "../../src/core/types/matrix-solve.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Value = string | number;
/** A thing of a figure; `dots` is the other kind of question. */
type Thing = Exclude<Prop, "dots">;

/** An arrow is the only shape that points somewhere. */
const PLAIN: readonly Shape[] = SHAPES.filter((s) => s !== "arrow");

const span = (least: number, most: number): number[] =>
  Array.from({ length: most - least + 1 }, (_, i) => least + i);

const VALUES: Readonly<Record<Thing, readonly Value[]>> = {
  shape: PLAIN,
  fill: span(...RANGES.fill),
  size: span(...RANGES.size),
  // More of them are hard to count at a glance.
  count: span(1, 6),
  turn: span(...RANGES.turn),
};

/** The rules each thing can follow so that no plainer one fits as well. */
const KINDS_OF: Readonly<Record<Thing, readonly Kind[]>> = {
  shape: ["same", "each"],
  fill: ["same", "each"],
  size: ["same", "each"],
  count: ["same", "step", "each", "plus", "minus"],
  turn: ["same", "step", "each"],
};
const DOT_KINDS: readonly Kind[] = ["or", "and", "xor", "first", "second"];
const DOT_SIZES: readonly number[] = [4, 9];
const OPS: Readonly<Record<string, (a: boolean, b: boolean) => boolean>> = {
  or: (a, b) => a || b,
  and: (a, b) => a && b,
  xor: (a, b) => a !== b,
  first: (a, b) => a && !b,
  second: (a, b) => b && !a,
};

/** Which of three things stand as in the right picture among the six: every
 * value of each thing three times. */
const TWOFOLD: readonly (readonly boolean[])[][] = [
  ["---", "-x-", "-xx", "x--", "x-x", "xxx"],
  ["---", "--x", "-xx", "x--", "xx-", "xxx"],
  ["---", "--x", "-x-", "x-x", "xx-", "xxx"],
].map((set) => set.map((s) => [...s].map((c) => c === "x")));

type Draw = {
  int(least: number, most: number): number;
  pick<T>(list: readonly T[]): T;
  shuffled<T>(list: readonly T[]): T[];
};

function drawing(next: () => number): Draw {
  const int = (least: number, most: number) =>
    least + Math.floor(next() * (most - least + 1));
  return {
    int,
    pick: (list) => list[int(0, list.length - 1)],
    shuffled: shuffler(next),
  };
}

/** What a figure question is to show. */
type Wish = {
  /** An arrow question: the shape stays, and it turns. */
  arrow: boolean;
  /** How many things change in the grid. */
  changing: number;
  kinds: readonly Kind[];
  /** A thing must follow one of these. */
  must?: readonly Kind[];
  /** The most of a figure in one picture, where it changes by steps. */
  most: number;
  /** Whether the right picture is to be one that the grid holds already. */
  held?: boolean;
};

/** The nine values of one thing under a rule along rows or columns. */
function grid(
  draw: Draw,
  thing: Thing,
  kind: Kind,
  most: number,
): Value[] | null {
  const values = VALUES[thing];
  const lines: Value[][] = [];
  if (kind === "same") {
    for (const v of draw.shuffled(values).slice(0, 3)) lines.push([v, v, v]);
  } else if (kind === "each") {
    const three = draw.shuffled(values).slice(0, 3);
    const columns = draw.shuffled([0, 1, 2]);
    for (const row of draw.shuffled([0, 1, 2]))
      lines.push(columns.map((c) => three[(c + row) % 3]));
  } else if (kind === "step") {
    const turns = thing === "turn";
    const by = turns
      ? draw.pick([1, 2, 3, 5, 6, 7])
      : draw.pick([1, 2, -1, -2]);
    const starts = (turns ? values : span(1, most)).filter(
      (v) => turns || (Number(v) + 2 * by >= 1 && Number(v) + 2 * by <= most),
    );
    if (starts.length < 3) return null;
    for (const start of draw.shuffled(starts).slice(0, 3))
      lines.push(
        [0, 1, 2].map((i) => {
          const v = Number(start) + i * by;
          return turns ? v % 8 : v;
        }),
      );
  } else {
    for (let row = 0; row < 3; row++) {
      const a = draw.int(1, 8);
      const b = draw.int(1, 8);
      const c = kind === "plus" ? a + b : Math.abs(a - b);
      if (c < 1 || c > most || a > most || b > most) return null;
      lines.push([a, b, c]);
    }
  }
  const isByColumn = draw.int(0, 1) === 1;
  return span(0, 8).map((i) => {
    const [row, col] = [Math.floor(i / 3), i % 3];
    return isByColumn ? lines[col][row] : lines[row][col];
  });
}

/** Whether the grid's own pictures tell little of the right one: two wrong
 * options at least are pictures it does not hold. */
const isHidden = (
  cells: readonly string[],
  options: readonly string[],
  right: string,
): boolean =>
  options.filter((p) => p !== right && !cells.includes(p)).length >= 2;

/** Whether every rule that fits leads to the right picture, and the plainest
 * rules are the ones meant. */
function isClear(q: Question, meant: ReadonlyMap<Prop, Kind>): boolean {
  const right = q.options[q.answer];
  for (const [prop, list] of fits(q)) {
    const value = typeof right === "string" ? right : right[prop as Thing];
    if (list.length === 0 || list.some((f) => f.value !== value)) return false;
  }
  const rules = rulesOf(q);
  return (
    rules.length === meant.size &&
    rules.every((r) => meant.get(r.prop) === r.kind)
  );
}

/** Wrong values of a thing, those that the grid shows first. Where it does not
 * show the right one, one that it does not show either comes before them. */
function wrongValues(
  draw: Draw,
  thing: Thing,
  right: Value,
  shown: readonly Value[],
): Value[] {
  const near =
    thing === "turn"
      ? [1, 2, 6, 7].map((by) => (Number(right) + by) % 8)
      : thing === "count"
        ? [-2, -1, 1, 2]
            .map((by) => Number(right) + by)
            .filter((v) => v >= 1 && v <= 9)
        : VALUES[thing];
  const seen = draw.shuffled([...new Set(shown)]);
  const others = draw.shuffled(near);
  const unseen = seen.includes(right)
    ? []
    : others.filter((v) => v !== right && !seen.includes(v)).slice(0, 1);
  return [...new Set([...unseen, ...seen, ...others])].filter(
    (v) => v !== right,
  );
}

function figureQuestion(draw: Draw, wish: Wish): Question | null {
  const { arrow, changing } = wish;
  const things: Thing[] = [];
  const scales = draw.shuffled<Thing>(["fill", "size", "count"]);
  const open: Thing[] = arrow ? scales : draw.shuffled(["shape", ...scales]);
  if (arrow) things.push("turn");
  for (const thing of open) {
    if (things.length === changing) break;
    // Many small figures: their sizes would be hard to tell apart.
    const other = thing === "size" ? "count" : "size";
    if ((thing === "size" || thing === "count") && things.includes(other))
      continue;
    things.push(thing);
  }
  if (things.length < changing) return null;

  const meant = new Map<Prop, Kind>();
  const grids = new Map<Thing, Value[]>();
  for (const [i, thing] of things.entries()) {
    const able = KINDS_OF[thing].filter(
      (k) => wish.kinds.includes(k) && (thing !== "turn" || k !== "same"),
    );
    const wanted = able.filter((k) => wish.must?.includes(k));
    const kind = draw.pick(i === 0 && wanted.length > 0 ? wanted : able);
    const values = grid(draw, thing, kind, wish.most);
    if (!values) return null;
    meant.set(thing, kind);
    grids.set(thing, values);
  }
  if (wish.must && ![...meant.values()].some((k) => wish.must?.includes(k)))
    return null;

  // With one thing only there are not six pictures: a thing that stays the
  // same in the grid is wrong in some of them.
  let still: { thing: Thing; value: Value } | undefined;
  if (things.length === 1) {
    const free = draw.shuffled<Thing>(
      (arrow
        ? (["fill", "size", "count"] as const)
        : (["shape", "fill", "size", "count"] as const)
      ).filter(
        (t) =>
          !things.includes(t) &&
          !(t === "size" && things.includes("count")) &&
          !(t === "count" && things.includes("size")),
      ),
    );
    const thing = free[0];
    still = {
      thing,
      value: draw.pick(thing === "count" ? [1, 2, 3] : VALUES[thing]),
    };
    meant.set(thing, "same");
  }

  const dims = still ? [things[0], still.thing] : things;
  const answerOf = (thing: Thing): Value =>
    still?.thing === thing ? still.value : (grids.get(thing)?.[8] ?? 0);
  const shown = (thing: Thing) =>
    still?.thing === thing ? [] : (grids.get(thing)?.slice(0, 8) ?? []);
  const plain = arrow ? "arrow" : draw.pick(PLAIN);
  const picture = (valueFor: (thing: Thing) => Value): Figure => {
    const out: Record<string, Value> = { shape: plain };
    for (const thing of dims) out[thing] = valueFor(thing);
    return out as Figure;
  };

  const cells = span(0, 7).map((i) =>
    picture((thing) =>
      still?.thing === thing ? still.value : (grids.get(thing)?.[i] ?? 0),
    ),
  );
  let options: Figure[];
  if (dims.length === 2) {
    const sizes = draw.shuffled([2, 3]);
    const [first, second] = dims.map((thing, i) => [
      answerOf(thing),
      ...wrongValues(draw, thing, answerOf(thing), shown(thing)).slice(
        0,
        sizes[i] - 1,
      ),
    ]);
    if (first.length * second.length !== 6) return null;
    options = first.flatMap((a) =>
      second.map((b) => picture((t) => (t === dims[0] ? a : b))),
    );
  } else {
    const wrong = dims.map(
      (thing) =>
        wrongValues(draw, thing, answerOf(thing), shown(thing))[0] ?? 0,
    );
    options = draw.pick(TWOFOLD).map((isWrong) =>
      picture((t) => {
        const i = dims.indexOf(t);
        return isWrong[i] ? wrong[i] : answerOf(t);
      }),
    );
  }
  const right = keyOf(picture(answerOf));
  const order = draw.shuffled(options);
  const question: Question = {
    kind: "figure",
    cells,
    options: order,
    answer: order.findIndex((p) => keyOf(p) === right),
  };
  if (new Set(order.map(keyOf)).size !== 6) return null;
  // A value the grid never shows must not be the right one's alone. There may be
  // no second such value near it.
  const isUnseen = (t: Thing, v: Value) => !shown(t).includes(v);
  const isAlone = dims.some(
    (t) =>
      still?.thing !== t &&
      isUnseen(t, answerOf(t)) &&
      order.every((p) => p[t] === answerOf(t) || !isUnseen(t, p[t] as Value)),
  );
  if (isAlone) return null;
  const held = cells.map(keyOf);
  if (wish.held !== undefined && held.includes(right) !== wish.held)
    return null;
  if (!isHidden(held, order.map(keyOf), right)) return null;
  // Nor may it be the only one made of nothing but what the grid shows.
  const known = order.filter((p) =>
    dims.every((t) => cells.some((c) => c[t] === p[t])),
  );
  if (known.length === 1 && keyOf(known[0]) === right) return null;
  // The thing that stays is no rule to find: `rulesOf` leaves it out.
  if (still) meant.delete(still.thing);
  return isClear(question, meant) ? question : null;
}

function dotsQuestion(draw: Draw): Question | null {
  const n = draw.pick(DOT_SIZES);
  const kind = draw.pick(DOT_KINDS);
  const dots = () =>
    Array.from({ length: n }, () => (draw.int(0, 1) ? "*" : ".")).join("");
  const join = (a: string, b: string) =>
    [...a]
      .map((c, i) => (OPS[kind](c === "*", b[i] === "*") ? "*" : "."))
      .join("");
  const lines: string[][] = [];
  for (let row = 0; row < 3; row++) {
    const a = dots();
    const b = dots();
    const c = join(a, b);
    // Else the rule does not show in this line.
    if (a === b || c === a || c === b || !c.includes("*")) return null;
    lines.push([a, b, c]);
  }
  const isByColumn = draw.int(0, 1) === 1;
  const all = span(0, 8).map((i) => {
    const [row, col] = [Math.floor(i / 3), i % 3];
    return isByColumn ? lines[col][row] : lines[row][col];
  });
  // Three groups of dots are turned over together, so that each is wrong in
  // three of the six pictures.
  const places = draw.shuffled(span(0, n - 1));
  const many = n === 4 ? 1 : 2;
  const groups = [0, 1, 2].map((g) => places.slice(g * many, (g + 1) * many));
  const right = all[8];
  const options = draw.shuffled(
    draw
      .pick(TWOFOLD)
      .map((isWrong) =>
        [...right]
          .map((c, i) =>
            groups.some((g, k) => isWrong[k] && g.includes(i))
              ? c === "*"
                ? "."
                : "*"
              : c,
          )
          .join(""),
      ),
  );
  const cells = all.slice(0, 8);
  const known = options.filter((p) =>
    [...p].every((c, i) => cells.some((cell) => cell[i] === c)),
  );
  if (known.length === 1 && known[0] === right) return null;
  if (!isHidden(cells, options, right)) return null;
  const question: Question = {
    kind: "dots",
    cells,
    options,
    answer: options.indexOf(right),
  };
  return isClear(question, new Map([["dots", kind]])) ? question : null;
}

/** The questions of a round, as wishes; null is a question with dots. In easy
 * and medium rounds one right picture in three is one the grid holds: else it
 * would mostly be the new one, or mostly one of the old. */
function wishes(draw: Draw, aim: Ranked): (Wish | null)[] {
  const held = () => draw.int(0, 2) === 0;
  if (aim === "easy") {
    const kinds: Kind[] = ["same", "step"];
    const many = draw.shuffled([draw.int(1, 2), 2, draw.int(1, 2)]);
    return many.map((changing) => ({
      arrow: draw.int(0, 4) === 0,
      changing,
      kinds,
      most: 5,
      held: held(),
    }));
  }
  const kinds: Kind[] = ["same", "step", "each", "plus", "minus"];
  if (aim === "medium") {
    const two = { changing: 2, kinds, most: 9 };
    return draw.shuffled<Wish>([
      { ...two, arrow: true, must: ["step", "each"], held: held() },
      { ...two, arrow: false, must: ["plus", "minus"], held: held() },
      { ...two, arrow: false, must: ["each"], held: held() },
      {
        ...two,
        arrow: draw.int(0, 3) === 0,
        must: ["step", "each"],
        held: held(),
      },
    ]);
  }
  const three = (must?: Kind[]): Wish => ({
    arrow: draw.int(0, 3) === 0,
    changing: 3,
    kinds,
    must,
    most: 9,
  });
  return draw.shuffled<Wish | null>([
    null,
    null,
    three(["plus", "minus"]),
    three(["each"]),
    three(),
  ]);
}

/** One text for a question's grid and right picture, however `exam.vary` shows
 * them: the plain shapes under other names, the dots turned. The wrong options
 * don't count, as the same grid with others is the same question. */
function lookOf(names: readonly (readonly Shape[])[], q: Question): string {
  const text = (change: (p: Picture) => string) =>
    canonical([q.cells.map(change), change(q.options[q.answer])]);
  if (q.kind === "dots") {
    return TURNS.map((turn) =>
      text((p) => {
        const dots = p as string;
        const rows = dots.match(dots.length === 4 ? /../g : /.../g) ?? [];
        return turnRows(rows, turn).join("");
      }),
    ).sort()[0];
  }
  const used = new Set(
    [...q.cells, q.options[q.answer]].map((p) => (p as Figure).shape),
  );
  if (![...used].some((s) => PLAIN.includes(s)))
    return text((p) => keyOf(p as Figure));
  let least = "";
  for (const order of names) {
    const look = text((p) => {
      const f = p as Figure;
      const i = PLAIN.indexOf(f.shape);
      return keyOf(i < 0 ? f : { ...f, shape: order[i] });
    });
    if (!least || look < least) least = look;
  }
  return least;
}

const orders = <T>(list: readonly T[]): T[][] =>
  list.length === 0
    ? [[]]
    : list.flatMap((x, i) =>
        orders(list.filter((_, j) => j !== i)).map((rest) => [x, ...rest]),
      );

function effortOf(data: unknown): number {
  const { questions } = data as MatrixData;
  return questions.reduce(
    (sum, q) =>
      sum +
      rulesOf(q).reduce((all, r) => all + 30 * KINDS.indexOf(r.kind) + 100, 0),
    200 * questions.length,
  );
}

/** Tries for one question. */
const QUESTION_TRIES = 500;

/** A generator for one batch. */
export function maker(): Generator {
  const names = orders(PLAIN);
  /** The looks of all questions so far. */
  const used = new Set<string>();

  return {
    make(next, aim) {
      const draw = drawing(next);
      const questions: Question[] = [];
      const looks: string[] = [];
      for (const wish of wishes(draw, aim)) {
        let found: Question | null = null;
        for (let t = 0; t < QUESTION_TRIES && !found; t++) {
          const q = wish ? figureQuestion(draw, wish) : dotsQuestion(draw);
          if (!q) continue;
          const look = lookOf(names, q);
          if (used.has(look) || looks.includes(look)) continue;
          found = q;
          looks.push(look);
        }
        if (!found) return { no: "no question" };
        questions.push(found);
      }
      const data: MatrixData = { questions };
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      for (const look of looks) used.add(look);
      const rules = questions.map(rulesOf);
      return {
        data,
        effort: effortOf(data),
        facts: {
          questions: questions.length,
          "most things changing": Math.max(...rules.map((r) => r.length)),
          "questions with dots": questions.filter((q) => q.kind === "dots")
            .length,
          "highest rank of a rule": Math.max(
            ...rules.flat().map((r) => KINDS.indexOf(r.kind)),
          ),
        },
      };
    },
    same(data) {
      return canonical(
        (data as MatrixData).questions.map((q) => lookOf(names, q)).sort(),
      );
    },
    effortOf,
    known(data) {
      for (const q of (data as MatrixData).questions) {
        used.add(lookOf(names, q));
      }
    },
  };
}
