// Makes rounds of Slices. The cuts of every solid are listed once and sorted
// into questions: cuts of one solid whose shapes a player takes for the same
// are one question. A round draws its questions from that list and takes as
// wrong options other cuts whose shapes are told apart from the right one. Two
// rounds share at most one question.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { direct, seen, unique } from "../../src/core/types/slice.ts";
import {
  areaOf,
  type Cut,
  dot,
  levelProblem,
  MIN_AREA,
  optionsOf,
  type Row,
  type SliceData,
  SOLID_NAMES,
  type SolidName,
  seenShape,
  shapeOf,
  sidesOf,
  unit,
} from "../../src/core/types/slice-sim.ts";
import {
  APART,
  planesSeen,
  shapeDistance,
} from "../../src/core/types/slice-solve.ts";
import { shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Shape = ReturnType<typeof shapeOf>;
type Range = readonly [least: number, most: number];

const ROUNDED: readonly SolidName[] = ["cylinder", "cone", "sphere"];
const isRound = (solid: SolidName) => ROUNDED.includes(solid);

/** Lengths of the sides of a shape of area 1. */
const sidesIn = (shape: Shape): number[] => {
  const k = 1 / Math.sqrt(areaOf(shape));
  return shape.map((a, i) => {
    const b = shape[(i + 1) % shape.length];
    return Math.hypot(b.x - a.x, b.y - a.y) * k;
  });
};

/** How far the outline turns at each point, in degrees. */
const turnsIn = (shape: Shape): number[] =>
  shape.map((p, i) => {
    const a = shape[(i + shape.length - 1) % shape.length];
    const b = shape[(i + 1) % shape.length];
    const [ux, uy, vx, vy] = [p.x - a.x, p.y - a.y, b.x - p.x, b.y - p.y];
    return (
      (Math.atan2(Math.abs(ux * vy - uy * vx), ux * vx + uy * vy) * 180) /
      Math.PI
    );
  });

/** The second moments of a shape about its middle, the smaller by the larger:
 * how wide it is for its length, whatever its size and turn. */
function widthOf(shape: Shape): number {
  let [cx, cy, sum, xx, yy, xy] = [0, 0, 0, 0, 0, 0];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length];
    const k = a.x * b.y - b.x * a.y;
    sum += k;
    cx += (a.x + b.x) * k;
    cy += (a.y + b.y) * k;
    xx += (a.x * a.x + a.x * b.x + b.x * b.x) * k;
    yy += (a.y * a.y + a.y * b.y + b.y * b.y) * k;
    xy += (a.x * b.y + 2 * a.x * a.y + 2 * b.x * b.y + b.x * a.y) * k;
  });
  const [mx, my] = [cx / (3 * sum), cy / (3 * sum)];
  const a = xx / 12 - (mx * mx * sum) / 2;
  const b = yy / 12 - (my * my * sum) / 2;
  const c = xy / 24 - (mx * my * sum) / 2;
  const mid = (a + b) / 2;
  const off = Math.hypot((a - b) / 2, c);
  return (Math.abs(mid) - off) / (Math.abs(mid) + off);
}

/** A rectangle 4 times as long as wide is this wide. */
const LEAST_WIDE = 1 / 16;

/** A turn of a curved outline is smaller than this, that of a corner not. */
const ROUND_TURN = 35;

/** The corners a player counts: none on a circle or an oval. */
const cornersOf = (solid: SolidName, shape: Shape): number =>
  isRound(solid)
    ? turnsIn(shape).filter((turn) => turn > ROUND_TURN).length
    : shape.length;

/** Whether the shape shows what it is: no side too short to see, no corner
 * next to straight, and a curve with a straight side or clearly without. */
function isPlainToSee(solid: SolidName, shape: Shape): boolean {
  // A strip can hardly be told from another one.
  if (widthOf(shape) < LEAST_WIDE) return false;
  const sides = sidesIn(shape);
  if (!isRound(solid))
    return sides.every((s) => s >= 0.2) && turnsIn(shape).every((t) => t >= 20);
  const longest = Math.max(...sides);
  return longest < 0.25 || (longest > 0.45 && cornersOf(solid, shape) >= 2);
}

const isSlanted = ({ n: [x, y, z] }: Cut): boolean =>
  (x !== 0 || y !== 0) && z !== 0;

function effortOf(data: unknown): number {
  const { rows } = data as SliceData;
  return (
    600 * rows.filter(({ cut }) => isSlanted(cut)).length +
    500 * rows.flatMap((row) => row.wrong.filter((w) => "seen" in w)).length +
    100 *
      Math.max(
        ...rows.map(({ solid, cut }) => cornersOf(solid, shapeOf(solid, cut))),
      )
  );
}

// ---- what a shape looks like, whatever its size and turn -------------------

// ---- the list of cuts ------------------------------------------------------

/** A cut of one solid as the list holds it. */
type Listed = {
  solid: SolidName;
  cut: Cut;
  shape: Shape;
  corners: number;
  /** Its question: equal for one solid and one shape. */
  question: string;
};

const MIN_DEEP = 0.1;

/** As `levelProblem` asks of a cut. */
function isThrough(solid: SolidName, { n, d }: Cut, shape: Shape): boolean {
  if (areaOf(shape) < MIN_AREA) return false;
  if (solid === "sphere") return Math.abs(d) <= 1.2 - MIN_DEEP;
  const far = sidesOf(solid).flatMap(({ points }) =>
    points.map((p) => dot(p, unit(n)) - d),
  );
  return Math.min(...far) <= -MIN_DEEP && Math.max(...far) >= MIN_DEEP;
}

const divisor = (a: number, b: number): number =>
  b === 0 ? Math.abs(a) : divisor(b, a % b);

/** Every direction once: neither twice as long nor turned about. */
function directions(): [number, number, number][] {
  const steps = [-2, -1, 0, 1, 2];
  return steps.flatMap((x) =>
    steps.flatMap((y) =>
      steps.flatMap((z): [number, number, number][] => {
        const first = [x, y, z].find((v) => v !== 0);
        const once = divisor(divisor(x, y), z) === 1;
        return first !== undefined && first > 0 && once ? [[x, y, z]] : [];
      }),
    ),
  );
}

const DEPTHS = [-12, -10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10, 12].map(
  (d) => d / 10,
);

/** A player takes two cuts of one solid with shapes this near to each other
 * for the same one: they are one question. */
const ALIKE = 0.05;

const textOf = (solid: SolidName, { n, d }: Cut) => `${solid} ${n.join()} ${d}`;

type List = {
  cuts: Listed[];
  /** The question of any cut, in the list or not. */
  questionOf(solid: SolidName, cut: Cut): string;
};

function listed(): List {
  const cuts: Listed[] = [];
  const known = new Map<string, string>();
  /** The first shape of each question. */
  const firsts = new Map<SolidName, { shape: Shape; question: string }[]>(
    SOLID_NAMES.map((solid) => [solid, []]),
  );
  /** Solid and measures of a shape -> its question: the search is slow, and
   * most cuts are turns and mirror images of one seen before. */
  const found = new Map<string, string>();
  const measureOf = (solid: SolidName, shape: Shape) =>
    `${solid} ${widthOf(shape).toFixed(4)} ${sidesIn(shape)
      .map((side) => side.toFixed(4))
      .sort()}`;
  const ofShape = (solid: SolidName, shape: Shape) =>
    firsts.get(solid)?.find((q) => shapeDistance(q.shape, shape) <= ALIKE)
      ?.question;
  for (const solid of SOLID_NAMES) {
    for (const n of directions()) {
      for (const d of DEPTHS) {
        const cut: Cut = { n, d };
        const shape = shapeOf(solid, cut);
        if (!isThrough(solid, cut, shape) || !isPlainToSee(solid, shape))
          continue;
        const measure = measureOf(solid, shape);
        let question = found.get(measure) ?? ofShape(solid, shape);
        if (!question) {
          const all = firsts.get(solid) ?? [];
          question = `${solid} ${all.length}`;
          all.push({ shape, question });
        }
        found.set(measure, question);
        const corners = cornersOf(solid, shape);
        cuts.push({ solid, cut, shape, corners, question });
        known.set(textOf(solid, cut), question);
      }
    }
  }
  return {
    cuts,
    questionOf(solid, cut) {
      const has = known.get(textOf(solid, cut));
      if (has) return has;
      const shape = shapeOf(solid, cut);
      return (
        found.get(measureOf(solid, shape)) ??
        ofShape(solid, shape) ??
        textOf(solid, cut)
      );
    },
  };
}

// ---- rounds ----------------------------------------------------------------

/** What the rounds of an aim are like. */
type Round = {
  questions: number;
  slanted: Range;
  /** How many options show the cut as it looks from the side. */
  traps: Range;
  /** Wrong options of another solid, at most. */
  strangers: number;
};

const ROUNDS: Readonly<Record<Ranked, Round>> = {
  easy: { questions: 3, slanted: [0, 0], traps: [0, 0], strangers: 3 },
  medium: { questions: 4, slanted: [1, 2], traps: [1, 2], strangers: 1 },
  hard: { questions: 5, slanted: [4, 5], traps: [0, 1], strangers: 1 },
};

/** The shapes of a hard round: 5 to 8 corners, or a curve with a straight
 * side. */
const isHardShape = ({ solid, shape }: Listed): boolean => {
  const corners = cornersOf(solid, shape);
  // A rectangle cut from a cylinder is not round.
  return isRound(solid)
    ? corners >= 2 && shape.length > 8
    : corners >= 5 && corners <= 8;
};

/** The corners an upright or flat cut can have. The four options of an easy
 * question have four of these, the right one each as often as any other: so
 * counting the corners tells it, and nothing else does. */
const EASY_CORNERS = [0, 2, 3, 4, 6];

/** Options nearer to each other than this are hardly told apart. */
const CLEAR = APART + 0.02;
/** The two shapes of a trap are this far apart, at least. */
const SQUEEZED = 0.12;

/** The longer side by the shorter one of a rectangle; else undefined. */
const oblongOf = (shape: Shape): number | undefined => {
  if (shape.length !== 4 || turnsIn(shape).some((t) => Math.abs(t - 90) > 1))
    return undefined;
  const sides = sidesIn(shape);
  return Math.max(...sides) / Math.min(...sides);
};

/** Two rectangles are told apart by eye from this factor in how long they are
 * on. */
const LONGER = 1.35;

const isOtherRectangle = (a: Shape, b: Shape): boolean => {
  const [one, two] = [oblongOf(a), oblongOf(b)];
  if (one === undefined || two === undefined) return true;
  return Math.max(one / two, two / one) >= LONGER;
};

const isEasyPair = (a: Shape, b: Shape): boolean => {
  const few = (s: Shape) => Math.min(s.length, 12);
  return shapeDistance(a, b) >= (few(a) === few(b) ? 0.15 : CLEAR);
};

const isInSight = (cut: Cut) =>
  planesSeen({ rows: [{ solid: "cube", cut, wrong: [], at: 0 }] });

/** A generator for one batch. */
export function maker(): Generator {
  let list: List | undefined;
  const all = () => {
    list ??= listed();
    return list;
  };
  /** For each question the earlier rounds that ask it. */
  const askedIn = new Map<string, number[]>();
  let rounds = 0;

  const questionsOf = ({ rows }: SliceData): string[] =>
    rows.map(({ solid, cut }) => all().questionOf(solid, cut));

  const remember = (data: SliceData) => {
    for (const question of questionsOf(data)) {
      askedIn.set(question, [...(askedIn.get(question) ?? []), rounds]);
    }
    rounds++;
  };

  return {
    make(next, aim) {
      const { cuts } = all();
      const round = ROUNDS[aim];
      const shuffled = shuffler(next);
      const draw = ([least, most]: Range) =>
        least + Math.floor(next() * (most - least + 1));
      const pick = <T>(from: readonly T[]): T =>
        from[draw([0, from.length - 1])];

      const slanted = draw(round.slanted);
      // Two slanted cuts and two traps would reach the effort of a hard round.
      const traps = aim === "medium" && slanted === 2 ? 1 : draw(round.traps);
      const isWanted = (listed: Listed, isTilted: boolean) =>
        isSlanted(listed.cut) === isTilted &&
        (aim !== "hard" || isHardShape(listed)) &&
        (aim !== "easy" || isInSight(listed.cut) === "home") &&
        isInSight(listed.cut) !== "never";

      /** For each earlier round how many of its questions this one has. */
      const shared = new Map<number, number>();
      const solids = new Set<SolidName>();
      const rows: Row[] = [];
      let trapsLeft = traps;
      for (let i = 0; i < round.questions; i++) {
        const isTilted = i < slanted;
        // Of an easy question first the corners are drawn: else most of them
        // would be rectangles.
        const kinds = aim === "easy" ? shuffled(EASY_CORNERS) : undefined;
        let right: Listed | undefined;
        // A solid first, then one of its questions, the least asked of a few:
        // else the solids with the most cuts would come up most.
        for (let t = 0; t < 40 && !right; t++) {
          const solid = pick(
            shuffled(SOLID_NAMES.filter((s) => !solids.has(s))),
          );
          const ofSolid = cuts.filter(
            (c) =>
              c.solid === solid &&
              isWanted(c, isTilted) &&
              (!kinds || c.corners === kinds[0]),
          );
          if (ofSolid.length === 0) continue;
          const questions = [...new Set(ofSolid.map((c) => c.question))];
          const few = Array.from({ length: 4 }, () => pick(questions))
            .filter((q) => (askedIn.get(q) ?? []).every((r) => !shared.has(r)))
            .sort(
              (a, b) =>
                (askedIn.get(a)?.length ?? 0) - (askedIn.get(b)?.length ?? 0),
            );
          if (few.length === 0) continue;
          right = pick(ofSolid.filter((c) => c.question === few[0]));
        }
        if (!right) return { no: "no question left" };

        const { solid, cut, shape } = right;
        const options: Shape[] = [shape];
        const wrong: Row["wrong"] = [];
        const trap = seenShape(solid, cut);
        // A cut seen nearly edge on leaves a strip, which nobody takes.
        if (
          trapsLeft > 0 &&
          shapeDistance(shape, trap) >= SQUEEZED &&
          widthOf(trap) >= LEAST_WIDE
        ) {
          options.push(trap);
          wrong.push({ seen: true });
          trapsLeft--;
        }
        const isApart = (other: Shape) =>
          options.every(
            (o) =>
              isOtherRectangle(o, other) &&
              (aim === "easy"
                ? isEasyPair(o, other)
                : shapeDistance(o, other) >= CLEAR),
          );
        const strangers = draw([0, round.strangers]);
        for (let t = 0; t < 24 && wrong.length < 3; t++) {
          // Where the solid has too few shapes of its own, another one helps
          // out: in an easy round for all three if need be, else for two at
          // most, so that the solid drawn still tells.
          const others = wrong.filter((w) => "solid" in w).length;
          const isStranger =
            others < strangers ||
            (t >= 8 && t % 2 === 0 && others < (aim === "easy" ? 3 : 2));
          const from = cuts.filter(
            (c) =>
              (c.solid === solid) !== isStranger &&
              c.question !== right.question &&
              (!kinds ||
                (!isSlanted(c.cut) && c.corners === kinds[wrong.length + 1])),
          );
          if (from.length === 0) continue;
          // For a round that is not easy the new option is like one of those
          // there are, with as many points or not far from it. Like any of
          // them, so that the right one is not the one in the middle. In a
          // hard round it has no fewer corners than the right polygon, mostly:
          // else that would too often be the one with the most.
          const like = pick(options);
          const isNear = (c: Listed) => {
            if (aim === "medium")
              return Math.abs(c.shape.length - like.length) <= (t % 2) * 2;
            if (isRound(solid)) return isRound(c.solid);
            const more = cornersOf(c.solid, c.shape) - shape.length;
            return t % 2 === 0
              ? !isRound(c.solid) && more === 0
              : isRound(c.solid) || (more >= 0 && more <= 2);
          };
          // The last tries take any cut.
          const alike = aim === "easy" || t >= 14 ? [] : from.filter(isNear);
          const among = alike.length === 0 ? from : alike;
          const near = Array.from({ length: 12 }, () => pick(among)).filter(
            (c) => isApart(c.shape),
          );
          if (aim !== "easy") {
            const far = new Map(
              near.map((c) => [c, shapeDistance(like, c.shape)]),
            );
            near.sort((a, b) => (far.get(a) ?? 0) - (far.get(b) ?? 0));
          }
          if (near.length === 0) continue;
          const other = near[0];
          options.push(other.shape);
          wrong.push({
            n: other.cut.n,
            d: other.cut.d,
            ...(other.solid !== solid && { solid: other.solid }),
          });
        }
        if (wrong.length < 3) return { no: "no wrong option" };

        const row: Row = {
          solid,
          cut,
          wrong: shuffled(wrong),
          at: draw([0, 3]),
        };
        rows.push(row);
        solids.add(solid);
        for (const r of askedIn.get(right.question) ?? []) shared.set(r, 1);
      }
      if (trapsLeft > 0) return { no: "no trap" };

      const data: SliceData = { rows: shuffled(rows) };
      const problem = levelProblem(data);
      if (problem) return { no: problem };
      if (unique(data) !== "unique") return { no: "not unique" };
      if (aim === "easy" && (!direct(data) || seen(data) !== "home")) {
        return { no: "not easy" };
      }
      if (seen(data) === "never") return { no: "hidden" };
      remember(data);
      const corners = data.rows.map(({ solid, cut }) =>
        cornersOf(solid, shapeOf(solid, cut)),
      );
      return {
        data,
        effort: effortOf(data),
        facts: {
          questions: data.rows.length,
          "slanted planes": data.rows.filter((r) => isSlanted(r.cut)).length,
          "options as seen from the side": traps,
          "fewest corners": Math.min(...corners),
          "most corners": Math.max(...corners),
          "least distance of two options": Math.round(
            100 *
              Math.min(
                ...data.rows.flatMap((row) =>
                  optionsOf(row).flatMap((a, i, options) =>
                    options.slice(0, i).map((b) => shapeDistance(a, b)),
                  ),
                ),
              ),
          ),
        },
      };
    },
    same(data) {
      return canonical(questionsOf(data as SliceData).sort());
    },
    effortOf,
    known(data) {
      remember(data as SliceData);
    },
    pool() {
      const questions = (is: (c: Listed) => boolean) =>
        new Set(
          all()
            .cuts.filter(is)
            .map((c) => c.question),
        ).size;
      return {
        questions: questions(() => true),
        "questions an easy round may ask": questions(
          (c) => !isSlanted(c.cut) && isInSight(c.cut) === "home",
        ),
        "questions a medium round may ask": questions(
          (c) => isInSight(c.cut) !== "never",
        ),
        "questions a hard round may ask": questions(
          (c) => isHardShape(c) && isInSight(c.cut) !== "never",
        ),
        "slanted questions a hard round may ask": questions(
          (c) =>
            isSlanted(c.cut) && isHardShape(c) && isInSight(c.cut) !== "never",
        ),
      };
    },
  };
}
