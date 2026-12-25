import { describe, expect, it } from "vitest";
import e01 from "../../levels/faces/fc-e01.json";
import h01 from "../../levels/faces/fc-h01.json";
import h02 from "../../levels/faces/fc-h02.json";
import m01 from "../../levels/faces/fc-m01.json";
import {
  fits,
  hintOf,
  type Puzzle,
  reviewTurns,
  shortened,
  stateAfter,
} from "../../src/client/board/layerPlay.ts";
import {
  arrowAt,
  arrowsOf,
  besideAt,
  degreesOf,
  dot,
  foldOf,
  type Look,
  long,
  onScreen,
  plus,
  pullOf,
  pullsOf,
  type Shape,
  seenOf,
  slabsOf,
  snapOf,
  spun,
  stickerAt,
} from "../../src/client/board/layerShape.ts";
import type { Turn } from "../../src/client/board/turns.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  CUBE,
  FRAMES,
  KEYS,
  RULES,
  TEXT,
} from "../../src/client/types/faces/guide-data.ts";
import {
  type FacesData,
  puzzleOf,
  shapeOf,
} from "../../src/client/types/faces/logic.ts";
import {
  check,
  isSolved,
  MAX_TURNS,
  after as turned,
} from "../../src/core/layers.ts";
import { cubeOf, startOf } from "../../src/core/types/faces-sim.ts";

const LEVELS = [e01, m01, h01, h02].map(
  (l) => [l.id, l.data as FacesData] as const,
);
const SIZES = [2, 3] as const;
/** Every view the board rests in. */
const LOOKS: Look[] = [-45, 25, 45].flatMap((tilt) =>
  [30, 120, 210, 300].map((angle) => ({ angle, tilt })),
);

/** The same numbers in every run. */
function dice(seed: number) {
  let s = seed;
  return (below: number) => {
    s = (s * 48271) % 2147483647;
    return s % below;
  };
}
const inSight = (shape: Shape, look: Look) =>
  shape.stickers.flatMap((_, i) => (seenOf(shape, look, i) ? i : []));

describe("faces shape", () => {
  it.each(SIZES)("size %i: a turn takes the stickers the rules move", (n) => {
    const [cube, shape] = [cubeOf(n), shapeOf(n)];
    for (const [grip, cut] of Object.entries(shape.grips)) {
      const slabs = slabsOf(shape, grip);
      expect(slabs.filter((s) => s.isTurning)).toHaveLength(1);
      const all = slabs.flatMap((s) => s.stickers);
      expect([...all].sort((a, b) => a - b)).toEqual(
        shape.stickers.map((_, i) => i),
      );
      const from = cube.turns.get(`${grip}+`) ?? [];
      const mine = slabs.find((s) => s.isTurning)?.stickers ?? [];
      from.forEach((old, place) => {
        const isMine = mine.includes(old);
        if (old !== place) expect(isMine).toBe(true);
        if (!isMine) return;
        // The picture ends exactly where the rules put it.
        const [a, b] = [shape.stickers[old], shape.stickers[place]];
        if (!a || !b) throw new Error("no sticker");
        const end = spun(a.center, cut.axis, 90);
        expect(long(plus(end, b.center, -1))).toBeLessThan(1e-6);
        const normal = shape.sides[a.side]?.normal ?? [0, 0, 0];
        const to = shape.sides[b.side]?.normal ?? [0, 0, 0];
        expect(dot(spun(normal, cut.axis, 90), to)).toBeCloseTo(1);
      });
    }
  });

  it.each(SIZES)("size %i: every layer can be pulled in every view", (n) => {
    const shape = shapeOf(n);
    for (const look of LOOKS) {
      const grips = inSight(shape, look).flatMap((i) => shape.pulls[i] ?? []);
      expect(new Set(grips).size).toBe(3 * n);
    }
  });

  it.each(SIZES)("size %i: a layer goes where the finger pulls it", (n) => {
    const shape = shapeOf(n);
    for (const look of LOOKS)
      for (const i of inSight(shape, look)) {
        const at = onScreen(look, shape.stickers[i]?.center ?? [0, 0, 0]);
        expect(stickerAt(shape, look, at)).toBe(i);
        const pulls = pullsOf(shape, look, i);
        expect(pulls).toHaveLength(2);
        for (const pull of pulls)
          for (const k of [0.3, -0.3]) {
            const drag = { x: pull.on.x * k, y: pull.on.y * k };
            expect(pullOf(pulls, drag)?.grip).toBe(pull.grip);
            const degrees = degreesOf(shape, i, pull, drag);
            expect(Math.sign(degrees)).toBe(Math.sign(k));
            // What is under the finger goes along with it.
            const { axis } = shape.grips[pull.grip] ?? { axis: [0, 0, 1] };
            const center = shape.stickers[i]?.center ?? [0, 0, 0];
            const near = onScreen(
              look,
              spun(center, axis as [number, number, number], degrees / 50),
            );
            const way = { x: near.x - at.x, y: near.y - at.y };
            expect(way.x * drag.x + way.y * drag.y).toBeGreaterThan(0);
          }
      }
  });

  it("snaps to whole turns, the short way round", () => {
    const shape = shapeOf(2);
    expect(
      [0, 29, 31, 119, 121, -29, -31].map((d) => snapOf(shape, d)),
    ).toEqual([0, 0, 1, 1, 2, 0, -1]);
    expect([1, 2, 3, 4, 5, -1, -3].map((n) => foldOf(shape, n))).toEqual([
      1, 2, -1, 0, 1, -1, 1,
    ]);
  });

  it.each(SIZES)(
    "size %i: the arrow keys reach every sticker in sight",
    (n) => {
      const shape = shapeOf(n);
      for (const look of LOOKS) {
        const seen = inSight(shape, look);
        const met = new Set([seen[0] ?? 0]);
        for (const i of met)
          for (const [x, y] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            const next = besideAt(shape, look, i, { x, y });
            if (next !== null) met.add(next);
          }
        expect(met.size).toBe(seen.length);
      }
    },
  );
});

describe("faces by clicks", () => {
  /** Click a sticker in sight, then the arrow for the turn. */
  const click = (shape: Shape, look: Look, turn: Turn): Turn | null => {
    for (const i of inSight(shape, look)) {
      const arrows = arrowsOf(shape, i);
      const want = arrows.find((a) => a.grip === turn.on && a.by === turn.by);
      if (!want) continue;
      const hit = arrowAt(arrows, look, onScreen(look, want.center));
      if (hit) return { on: hit.grip, by: hit.by };
    }
    return null;
  };

  it.each(LEVELS)("%s: is solved in every view", (_id, data) => {
    const puzzle = puzzleOf(data);
    const shape = shapeOf(data.size);
    for (const look of LOOKS) {
      const turns: Turn[] = [];
      for (const m of puzzle.wayHome(puzzle.start) ?? []) {
        const turn = { on: m.slice(0, -1), by: m.endsWith("+") ? 1 : -1 };
        const made = click(shape, look, turn);
        expect(made).toEqual(turn);
        if (made) turns.push(made);
      }
      expect(isSolved(puzzle.solid, stateAfter(puzzle, turns))).toBe(true);
    }
  });
});

describe("faces hints", () => {
  /** Hints alone until it is solved. */
  const finish = (puzzle: Puzzle, made: readonly Turn[]) => {
    let turns = made;
    for (let n = 0; n < 80; n++) {
      const s = stateAfter(puzzle, turns);
      if (isSolved(puzzle.solid, s)) break;
      const hint = hintOf(turns, puzzle.wayHome(s));
      turns = hint ? [...turns, hint] : [];
    }
    return shortened(turns);
  };

  it.each(LEVELS)("%s: end in turns verify accepts", (_id, data) => {
    const puzzle = puzzleOf(data);
    const cube = cubeOf(data.size);
    const names = [...cube.turns.keys()];
    const roll = dice(data.mix.length + 7);
    const far = Array.from({ length: 12 }, () => {
      const m = names[roll(names.length)] ?? "";
      return { on: m.slice(0, -1), by: m.endsWith("+") ? 1 : -1 };
    });
    for (const made of [[], far]) {
      const moves = finish(puzzle, made);
      expect(check(cube, startOf(data), moves)).toEqual({ ok: true });
      const review = reviewTurns(puzzle, { moves });
      expect(shortened(review)).toEqual(moves);
    }
  });

  it("takes the player's own turns back when the end is too far to see", () => {
    const made = [
      { on: "x0", by: 1 },
      { on: "z1", by: -1 },
    ];
    expect(hintOf(made, null)).toEqual({ on: "z1", by: 1 });
  });

  it("starts over when no room is left, and takes no turn beyond it", () => {
    const made = Array.from({ length: MAX_TURNS }, (_, i) => ({
      on: i % 2 ? "x0" : "z1",
      by: 1,
    }));
    expect(fits(made)).toBe(true);
    expect(fits([...made, { on: "y0", by: 1 }])).toBe(false);
    expect(hintOf(made, ["y0+"])).toBeNull();
  });

  it("shows nothing for a broken review", () => {
    const puzzle = puzzleOf({ size: 2, mix: ["z1+"] });
    for (const bad of [null, {}, { moves: "z1-" }, { moves: ["q"] }])
      expect(reviewTurns(puzzle, bad)).toEqual([]);
  });
});

describe("faces guide", () => {
  it("is a play with one wrong turn that ends solved", () => {
    FRAMES.forEach((f, i) => {
      const { pull } = f;
      const name = pull && `${pull.grip}${pull.by > 0 ? "+" : "-"}`;
      const next = FRAMES[i + 1];
      if (next) expect(next.s).toBe(name ? turned(CUBE, f.s, name) : f.s);
      // The hand holds what it pulls.
      if (pull) expect(shapeOf(2).pulls[f.hand]).toContain(pull.grip);
      expect(isSolved(CUBE, f.s)).toBe(f.solved === true);
    });
    expect(FRAMES.findIndex((f) => f.solved)).toBe(FRAMES.length - 1);
    expect(FRAMES.filter((f) => f.isWrong)).toHaveLength(1);
  });

  it("says it in a few short words, and names no color", () => {
    const texts = [TEXT, ...Object.values(RULES), ...KEYS.map((k) => k.text)];
    for (const text of texts) {
      expect(checkText(text)).toEqual([]);
      expect(text.en).not.toMatch(/red|blue|green|violet|yellow|white/i);
    }
  });
});
