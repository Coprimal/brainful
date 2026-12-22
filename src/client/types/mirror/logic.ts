import type { Cell, PieceSet, Placed } from "../../../core/pieces.ts";
import {
  boardOf,
  boxOf,
  check,
  type Line,
  linesOf,
  type MirrorData,
  shapeOf,
} from "../../../core/types/mirror-sim.ts";
import { BUDGET, complete } from "../../../core/types/mirror-solve.ts";
import {
  type At,
  fits,
  lying,
  type Play,
  placedOf,
  placesOf,
  put,
  sizeOf,
  startOf,
  turnsTo,
} from "../../board/pieces.ts";

// The pure part of the symmetry board that is its own: when it is solved, a
// piece turned where it lies, the mirror line's place, a review's board, and
// the hint. No DOM, no i18n.

export type { MirrorData };

/** What the board is: `wait` while pieces are left or no line is there;
 * `apart`: a line, but the pieces do not all touch; `solved`: hand it in. */
export type State =
  { is: "wait" | "apart" } | { is: "solved"; submission: { place: Placed[] } };

export function stateOf(d: MirrorData, play: Play): State {
  const place = placesOf(play);
  if (!place.every((p) => p !== null)) return { is: "wait" };
  const r = check(d, place);
  if (r.ok) return { is: "solved", submission: { place } };
  const apart = r.reason === "apart" && linesOf(shapeOf(d, place)).length > 0;
  return { is: apart ? "apart" : "wait" };
}

/** A review's board, only when verify accepts it; else the start. */
export function reviewPlay(d: MirrorData, submission: unknown): Play {
  const place = (submission as { place?: unknown } | null)?.place;
  if (!Array.isArray(place) || !check(d, place).ok) return startOf(boardOf(d));
  return {
    items: place.map(({ rot, x, y }) => ({ turns: rot, at: { x, y } })),
    order: [...place.keys()],
  };
}

/** Where a piece of size [w, h] at `at` lies once turned a quarter around its
 * middle. Four turns end where they began. */
export const spun = (at: At, [w, h]: readonly [number, number]): At => ({
  x: at.x + Math.trunc((w - h) / 2),
  y: at.y + Math.trunc((h - w) / 2),
});

/**
 * Piece `k` turned a quarter. On the board it turns around its middle and
 * moves to the nearest place with room; only with no room at all does it go
 * back to the tray.
 */
export function turnOn(set: PieceSet, play: Play, k: number): Play {
  const item = play.items[k];
  if (!item) return play;
  const turns = item.turns + 1;
  if (!item.at) {
    const items = play.items.map((o, i) => (i === k ? { ...o, turns } : o));
    return { ...play, items };
  }
  const to = spun(item.at, sizeOf(lying(set, k, item.turns)));
  const [w, h] = sizeOf(set.rows);
  let best: At | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const far = Math.hypot(x - to.x, y - to.y);
      if (far >= least || !fits(set, play, k, { x, y }, turns)) continue;
      least = far;
      best = { x, y };
    }
  return put(play, k, best, turns);
}

/** The two ends of a mirror line, a little longer than the shape where the
 * board has room. */
export type Ends = readonly [x1: number, y1: number, x2: number, y2: number];
export function endsOf(
  cells: readonly Cell[],
  line: Line,
  [bw, bh]: readonly [number, number],
): Ends {
  const { x, y, w, h } = boxOf(cells);
  const [cx, cy] = [x + w / 2, y + h / 2];
  const dx = line === "|" ? 0 : 1;
  const dy = line === "-" ? 0 : line === "/" ? -1 : 1;
  const reach = (dx ? w : h) / 2 + 0.45;
  const r = Math.min(
    reach,
    dx ? Math.min(cx, bw - cx) : reach,
    dy ? Math.min(cy, bh - cy) : reach,
  );
  return [cx - dx * r, cy - dy * r, cx + dx * r, cy + dy * r];
}

/** Every mirror line of the board, ready to draw. */
export function drawnLines(d: MirrorData, play: Play): Ends[] {
  const cells = shapeOf(d, placesOf(play));
  return linesOf(cells).map((line) => endsOf(cells, line, [d.w, d.h]));
}

/** `place` put piece `k` down; `back` took it off because the others can't be
 * joined around it; `other` took it off only to try another way. */
export type Hint = { kind: "place" | "back" | "other"; k: number; play: Play };

/**
 * The next step from any board. All searches of one press share a budget; when
 * it runs out nobody knows whether the board can still be completed, so the
 * known solution leads instead. `known` is that solution (core `complete`).
 */
export function nextHint(
  d: MirrorData,
  play: Play,
  known: () => readonly Placed[] | null,
  budget = BUDGET,
): Hint | null {
  const steps = { left: budget };
  const add = (full: readonly Placed[]): Hint | null => {
    const k = play.items.findIndex((item) => !item.at);
    const p = full[k];
    if (!p) return null;
    const turns = turnsTo(play.items[k]?.turns ?? 0, p.rot);
    return { kind: "place", k, play: put(play, k, { x: p.x, y: p.y }, turns) };
  };
  const off = (kind: "back" | "other", k: number): Hint => ({
    kind,
    k,
    play: put(play, k, null),
  });

  const now = complete(d, placesOf(play), steps);
  if (Array.isArray(now)) return add(now);
  const latest = [...play.order].reverse();
  const last = latest[0];
  if (now === "none") {
    if (last === undefined) return null;
    for (const k of latest) {
      const rest = complete(d, placesOf(put(play, k, null)), steps);
      if (Array.isArray(rest)) return off("back", k);
      if (rest === "unknown") break;
    }
    // Several are in the way: nothing says that it is this one.
    return off("other", last);
  }

  const full = known();
  if (!full) return last === undefined ? null : off("other", last);
  const cellsOf = (k: number, p: Placed | null | undefined) =>
    shapeOf(
      d,
      d.pieces.map((_, i) => (i === k ? (p ?? null) : null)),
    ).join(" ");
  const wrong = latest.find((k) => {
    const item = play.items[k];
    return cellsOf(k, item && placedOf(item)) !== cellsOf(k, full[k]);
  });
  return wrong === undefined ? add(full) : off("other", wrong);
}
