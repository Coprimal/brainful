import {
  cellsOf,
  likeness,
  type Placed,
  turned,
} from "../../../core/pieces.ts";
import { check, type PatchData } from "../../../core/types/patch-sim.ts";
import { BUDGET, complete } from "../../../core/types/patch-solve.ts";
import {
  type Item,
  type Play,
  pieceOf,
  placedOf,
  placesOf,
  put,
  startOf,
  turnsTo,
} from "../../board/pieces.ts";

// The pure part of the shapes board that is its own: when it is full, a
// review's board, and the hint. No DOM, no i18n.

export type { PatchData };
/** The submission once every piece is in place, else null. */
export function submissionOf(play: Play): { place: Placed[] } | null {
  const place = placesOf(play);
  return place.every((p) => p !== null) ? { place } : null;
}

/** A review's board, only when verify accepts it; else the start. */
export function reviewPlay(d: PatchData, submission: unknown): Play {
  const place = (submission as { place?: unknown } | null)?.place;
  if (!Array.isArray(place) || !check(d, place).ok) return startOf(d);
  // From the top down, for admin's step by step solution.
  const order = [...place.keys()].sort(
    (a, b) => place[a].y - place[b].y || place[a].x - place[b].x,
  );
  return {
    items: place.map(({ rot, x, y }) => ({ turns: rot, at: { x, y } })),
    order,
  };
}

/** `place` put piece `k` down; `back` took it off because the rest can't be
 * filled around it; `other` took it off only to try another way. */
export type Hint = { kind: "place" | "back" | "other"; k: number; play: Play };

/**
 * The next step from any board. All searches of one press share a budget; when
 * it runs out nobody knows whether the board can still be filled, so the known
 * solution leads instead. `known` is that solution (core `complete`).
 */
export function nextHint(
  d: PatchData,
  play: Play,
  known: () => readonly Placed[] | null,
  budget = BUDGET,
): Hint | null {
  const steps = { left: budget };
  const add = (full: readonly Placed[]): Hint | null => {
    const k = full
      .flatMap((_, i) => (play.items[i]?.at ? [] : i))
      .sort((a, b) => rank(full[a]) - rank(full[b]))[0];
    const p = full[k ?? -1];
    if (k === undefined || !p) return null;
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
  // Pieces that are alike may stand in for each other.
  const same = (k: number, p: Placed | null, j: number) =>
    p !== null &&
    likeness(pieceOf(d, k)) === likeness(pieceOf(d, j)) &&
    spots(d, k, p) === spots(d, j, full[j]);
  const free = new Set(full.keys());
  const wrong: number[] = [];
  for (const k of latest) {
    const p = placedOf(play.items[k] as Item);
    const j = [...free].find((i) => same(k, p, i));
    if (j === undefined) wrong.push(k);
    else free.delete(j);
  }
  if (wrong[0] !== undefined) return off("other", wrong[0]);
  // Every place left, given to a piece that is alike.
  const lent = [...full];
  for (const j of free) {
    const k = play.items.findIndex(
      (item, i) =>
        !item.at && likeness(pieceOf(d, i)) === likeness(pieceOf(d, j)),
    );
    const p = full[j];
    if (k < 0 || !p) continue;
    const rot = [0, 1, 2, 3].find(
      (r) => spots(d, k, { ...p, rot: r }) === spots(d, j, p),
    );
    if (rot === undefined) continue;
    lent[k] = { ...p, rot };
    return add(lent.map((q, i) => (i === k ? q : { ...q, y: 99 })));
  }
  return null;
}

const rank = (p: Placed | undefined) => (p ? p.y * 100 + p.x : 0);
const spots = (d: PatchData, k: number, p: Placed | undefined): string =>
  p
    ? cellsOf(turned(pieceOf(d, k), p.rot))
        .map(([x, y]) => `${x + p.x},${y + p.y}`)
        .join(" ")
    : "";
