import type { Dir } from "../../../core/iso.ts";
import {
  type Board,
  check,
  isSolved,
  nearest,
  type Setting,
  trace,
} from "../../../core/types/beam-sim.ts";
import { DELTA } from "../../board/steps.ts";

// The pure part of the Light Beam board: hints, a review's setting, the arrow
// keys, and how far a pillar still has to turn. No DOM, no i18n.

export const withTurn = (
  setting: Setting,
  pillar: number,
  q: number,
): number[] => setting.map((v, i) => (i === pillar ? q : v));

/**
 * The first pillar on the light's way that stands wrong for the nearest
 * solution, and how it has to stand; null once every crystal is lit.
 */
export function nextHint(
  board: Board,
  setting: Setting,
): { pillar: number; q: number } | null {
  if (isSolved(board, setting)) return null;
  const goal = nearest(board, setting);
  if (!goal) return null;
  const met = trace(board, setting).find(
    ({ pillar }) => pillar >= 0 && goal[pillar] !== setting[pillar],
  );
  return met ? { pillar: met.pillar, q: goal[met.pillar] ?? 0 } : null;
}

/** A review's setting, only when verify accepts it. */
export function reviewTurns(board: Board, submission: unknown): Setting | null {
  if (typeof submission !== "object" || submission === null) return null;
  const { turns } = submission as { turns?: unknown };
  return check(board, turns).ok ? (turns as number[]) : null;
}

/**
 * The pillar an arrow leads to from `pillar`: the nearest one that way, a step
 * aside counts double; `pillar` itself when there is none.
 */
export function pillarFrom(board: Board, pillar: number, dir: Dir): number {
  const from = board.pillars[pillar];
  const [dx, dy] = DELTA[dir];
  let best = pillar;
  let least = Number.POSITIVE_INFINITY;
  board.pillars.forEach((p, i) => {
    if (!from) return;
    const [x, y] = [p.x - from.x, p.y - from.y];
    const ahead = x * dx + y * dy;
    const aside = Math.abs(x * dy) + Math.abs(y * dx);
    const far = ahead + 2 * aside;
    if (ahead > 0 && far < least) [best, least] = [i, far];
  });
  return best;
}

/** From one place of a pillar to the next in degrees, the short way round. */
export const degreesTo = (from: number, to: number): number => {
  const by = (((to - from) % 4) + 4) % 4;
  return by === 3 ? -90 : by * 90;
};
