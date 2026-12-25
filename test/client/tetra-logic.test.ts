import { describe, expect, it } from "vitest";
import e01 from "../../levels/tetra/te-e01.json";
import h01 from "../../levels/tetra/te-h01.json";
import h02 from "../../levels/tetra/te-h02.json";
import m01 from "../../levels/tetra/te-m01.json";
import {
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
  seenOf,
  slabsOf,
  snapOf,
  spun,
  stickerAt,
} from "../../src/client/board/layerShape.ts";
import type { Turn } from "../../src/client/board/turns.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  FRAMES,
  KEYS,
  RULES,
  TEXT,
} from "../../src/client/types/tetra/guide-data.ts";
import {
  puzzleOf,
  SHAPE,
  type TetraData,
} from "../../src/client/types/tetra/logic.ts";
import { check, isSolved, after as turned } from "../../src/core/layers.ts";
import {
  CORNERS,
  PARTS,
  PYRAMID,
  startOf,
} from "../../src/core/types/tetra-sim.ts";

const LEVELS = [e01, m01, h01, h02].map(
  (l) => [l.id, l.data as TetraData] as const,
);
/** Every view the board rests in. */
const LOOKS: Look[] = SHAPE.tilts.flatMap((tilt) =>
  [30, 150, 270].map((angle) => ({ angle, tilt })),
);

/** The same numbers in every run. */
function dice(seed: number) {
  let s = seed;
  return (below: number) => {
    s = (s * 48271) % 2147483647;
    return s % below;
  };
}
const inSight = (look: Look) =>
  SHAPE.stickers.flatMap((_, i) => (seenOf(SHAPE, look, i) ? i : []));

describe("tetra shape", () => {
  it("a turn takes the stickers the rules move, to where they put them", () => {
    for (const [grip, cut] of Object.entries(SHAPE.grips)) {
      const slabs = slabsOf(SHAPE, grip);
      expect(slabs.filter((s) => s.isTurning)).toHaveLength(1);
      const all = slabs.flatMap((s) => s.stickers);
      expect([...all].sort((a, b) => a - b)).toEqual(
        SHAPE.stickers.map((_, i) => i),
      );
      const mine = slabs.find((s) => s.isTurning)?.stickers ?? [];
      const from = PYRAMID.turns.get(`${grip}+`) ?? [];
      from.forEach((old, place) => {
        expect(mine.includes(old)).toBe(mine.includes(place));
        if (old !== place) expect(mine).toContain(old);
        if (!mine.includes(old)) return;
        const [a, b] = [SHAPE.stickers[old], SHAPE.stickers[place]];
        if (!a || !b) throw new Error("no sticker");
        const end = spun(a.center, cut.axis, 120);
        expect(long(plus(end, b.center, -1))).toBeLessThan(1e-6);
        const normal = SHAPE.sides[a.side]?.normal ?? [0, 0, 0];
        const to = SHAPE.sides[b.side]?.normal ?? [0, 0, 0];
        expect(dot(spun(normal, cut.axis, 120), to)).toBeCloseTo(1);
        // Its tile lies on the other one's place, point on point.
        for (const c of a.corners) {
          const p = spun(c, cut.axis, 120);
          expect(
            Math.min(...b.corners.map((d) => long(plus(p, d, -1)))),
          ).toBeLessThan(1e-6);
        }
      });
    }
  });

  it("shows two equal sides from above and the floor from below", () => {
    for (const look of LOOKS) {
      const sides = new Set(inSight(look).map((i) => SHAPE.stickers[i]?.side));
      expect(sides.size).toBe((look.tilt ?? 0) > 0 ? 2 : 1);
      expect(sides.has(0)).toBe((look.tilt ?? 0) < 0);
      if (sides.size < 2) continue;
      const wide = [...sides].map((side) => {
        const xs = (SHAPE.sides[side ?? 0]?.points ?? []).map(
          (p) => onScreen(look, p).x,
        );
        return Math.max(...xs) - Math.min(...xs);
      });
      expect(wide[0]).toBeCloseTo(wide[1] ?? 0);
    }
  });

  it("every part can be pulled in every view from above", () => {
    for (const look of LOOKS.filter((l) => (l.tilt ?? 0) > 0)) {
      const grips = inSight(look).flatMap((i) => SHAPE.pulls[i] ?? []);
      expect(new Set(grips).size).toBe(CORNERS.length * PARTS.length);
    }
  });

  it("a part goes where the finger pulls it", () => {
    for (const look of LOOKS)
      for (const i of inSight(look)) {
        const center = SHAPE.stickers[i]?.center ?? [0, 0, 0];
        const at = onScreen(look, center);
        expect(stickerAt(SHAPE, look, at)).toBe(i);
        const pulls = pullsOf(SHAPE, look, i);
        expect(pulls).toHaveLength(3);
        for (const pull of pulls)
          for (const k of [0.3, -0.3]) {
            const drag = { x: pull.on.x * k, y: pull.on.y * k };
            expect(pullOf(pulls, drag)?.grip).toBe(pull.grip);
            const degrees = degreesOf(SHAPE, i, pull, drag);
            expect(Math.sign(degrees)).toBe(Math.sign(k));
            const axis = SHAPE.grips[pull.grip]?.axis ?? [0, 0, 1];
            // On its line the point next to the axis goes straight along; a
            // sticker at the end of the line goes round the corner instead.
            const next = plus(center, pull.way, -dot(center, pull.way));
            const from = onScreen(look, next);
            const to = onScreen(look, spun(next, axis, degrees / 50));
            const way = { x: to.x - from.x, y: to.y - from.y };
            const along =
              (way.x * drag.x + way.y * drag.y) /
              (Math.hypot(way.x, way.y) * Math.hypot(drag.x, drag.y));
            expect(along).toBeGreaterThan(0.95);
          }
      }
  });

  it("a tip under the finger does not spin away", () => {
    SHAPE.stickers.forEach((_, i) => {
      for (const grip of SHAPE.pulls[i] ?? [])
        expect(SHAPE.radius(grip, i)).toBeGreaterThanOrEqual(0.85);
    });
  });

  it("snaps to thirds from 40 degrees on, the short way round", () => {
    expect(
      [0, 39, 41, 159, 161, -39, -41].map((d) => snapOf(SHAPE, d)),
    ).toEqual([0, 0, 1, 1, 2, 0, -1]);
    expect([1, 2, 3, 4, -1, -2].map((n) => foldOf(SHAPE, n))).toEqual([
      1, -1, 0, 1, -1, 1,
    ]);
  });

  it("the arrow keys reach every sticker in sight", () => {
    for (const look of LOOKS) {
      const seen = inSight(look);
      const met = new Set([seen[0] ?? 0]);
      for (const i of met)
        for (const [x, y] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const next = besideAt(SHAPE, look, i, { x, y });
          if (next !== null) met.add(next);
        }
      expect(met.size).toBe(seen.length);
    }
  });
});

describe("tetra by clicks", () => {
  /** Click a sticker in sight, then the arrow for the turn. */
  const click = (look: Look, turn: Turn): Turn | null => {
    for (const i of inSight(look)) {
      const arrows = arrowsOf(SHAPE, i);
      const want = arrows.find((a) => a.grip === turn.on && a.by === turn.by);
      if (!want) continue;
      expect(arrows).toHaveLength(6);
      const hit = arrowAt(arrows, look, onScreen(look, want.center));
      if (hit) return { on: hit.grip, by: hit.by };
    }
    return null;
  };

  it.each(LEVELS)("%s: is solved in every view from above", (_id, data) => {
    const puzzle = puzzleOf(data);
    for (const look of LOOKS.filter((l) => (l.tilt ?? 0) > 0)) {
      const turns: Turn[] = [];
      for (const m of puzzle.wayHome(puzzle.start) ?? []) {
        const turn = { on: m.slice(0, -1), by: m.endsWith("+") ? 1 : -1 };
        const made = click(look, turn);
        expect(made).toEqual(turn);
        if (made) turns.push(made);
      }
      expect(isSolved(puzzle.solid, stateAfter(puzzle, turns))).toBe(true);
    }
  });
});

describe("tetra hints", () => {
  /** Hints alone until it is solved. */
  const finish = (puzzle: Puzzle, made: readonly Turn[]) => {
    let turns = made;
    for (let n = 0; n < 40; n++) {
      const s = stateAfter(puzzle, turns);
      if (isSolved(puzzle.solid, s)) break;
      const hint = hintOf(turns, puzzle.wayHome(s));
      turns = hint ? [...turns, hint] : [];
    }
    return shortened(turns);
  };

  it.each(LEVELS)("%s: end in turns verify accepts", (_id, data) => {
    const puzzle = puzzleOf(data);
    const names = [...PYRAMID.turns.keys()];
    const roll = dice(data.mix.length + 7);
    const far = Array.from({ length: 40 }, () => {
      const m = names[roll(names.length)] ?? "";
      return { on: m.slice(0, -1), by: m.endsWith("+") ? 1 : -1 };
    });
    for (const made of [[], far]) {
      const moves = finish(puzzle, made);
      expect(check(PYRAMID, startOf(data), moves)).toEqual({ ok: true });
      expect(shortened(reviewTurns(puzzle, { moves }))).toEqual(moves);
    }
  });
});

describe("tetra guide", () => {
  it("is a play with one wrong turn that ends solved, all in sight", () => {
    FRAMES.forEach((f, i) => {
      const { pull } = f;
      const name = pull && `${pull.grip}${pull.by > 0 ? "+" : "-"}`;
      const next = FRAMES[i + 1];
      if (next) expect(next.s).toBe(name ? turned(PYRAMID, f.s, name) : f.s);
      // The hand holds what it pulls, on a side that can be seen.
      if (pull) expect(SHAPE.pulls[f.hand]).toContain(pull.grip);
      expect(seenOf(SHAPE, { angle: 30, tilt: 25 }, f.hand)).toBe(true);
      expect(isSolved(PYRAMID, f.s)).toBe(f.solved === true);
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
