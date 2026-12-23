import {
  GAP_MS,
  LEAD_MS,
  LIT_MS,
  REST_MS,
  type RecallData,
} from "../../../core/types/recall-sim.ts";

// The pure part of the recall board: a round is shown step by step, then it
// is the player's turn. Squares are in the level's own numbering here; only
// the picture is turned (`turnedTo`). No DOM, no timers, no i18n.

export type Play = {
  /** The round on the board, from 0. */
  round: number;
  /** The right taps of this round so far. */
  taps: readonly number[];
  /**
   * `show`: its squares light up; `turn`: the player taps; `right` and
   * `wrong`: a short rest after the round's last tap or a wrong one.
   */
  phase: "show" | "turn" | "right" | "wrong";
  /** Of a show: 0 is the wait before it, then lit and dark by turns. */
  step: number;
  /** The square tapped wrong, during that rest. */
  wrong: number | null;
};

const showOf = (round: number): Play => ({
  round,
  taps: [],
  phase: "show",
  step: 0,
  wrong: null,
});

export const START = showOf(0);

/** The order of the round on the board. */
export const orderOf = (d: RecallData, p: Play): readonly number[] =>
  d.rounds[p.round] ?? [];

/** The square lit by the show, or null. */
export const litOf = (d: RecallData, p: Play): number | null =>
  p.phase === "show" && p.step % 2 === 1
    ? (orderOf(d, p)[(p.step - 1) / 2] ?? null)
    : null;

/** How long the board stays as it is (ms), or null: it waits for a tap. */
export function waitOf(p: Play): number | null {
  if (p.phase === "turn") return null;
  if (p.phase !== "show") return REST_MS;
  if (p.step === 0) return LEAD_MS;
  return p.step % 2 === 1 ? LIT_MS : GAP_MS;
}

/** The board after that time. */
export function ticked(d: RecallData, p: Play): Play {
  if (p.phase === "right") return showOf(p.round + 1);
  if (p.phase === "wrong") return showOf(p.round);
  if (p.phase === "turn") return p;
  return p.step < 2 * orderOf(d, p).length
    ? { ...p, step: p.step + 1 }
    : { ...p, phase: "turn", step: 0 };
}

/** A show that was cut short starts over; anything else goes on. */
export const resumed = (p: Play): Play =>
  p.phase === "show" && p.step > 0 ? showOf(p.round) : p;

/** The round once more from its first square, as after a wrong tap. */
export const again = (p: Play): Play => showOf(p.round);

/** The board of a solve: every square of the last round is tapped. */
export const solvedOn = (d: RecallData): Play => ({
  ...showOf(d.rounds.length - 1),
  taps: d.rounds.at(-1) ?? [],
  phase: "right",
});

/** The square to tap next, or null when it is not the player's turn. */
export const nextOf = (d: RecallData, p: Play): number | null =>
  p.phase === "turn" ? (orderOf(d, p)[p.taps.length] ?? null) : null;

export const isSolved = (d: RecallData, p: Play): boolean =>
  p.round === d.rounds.length - 1 && p.phase === "right";

export function tapped(d: RecallData, p: Play, square: number): Play {
  const next = nextOf(d, p);
  if (next === null) return p;
  // The round is shown again; the rounds before it stay done.
  if (square !== next) return { ...p, taps: [], phase: "wrong", wrong: square };
  const taps = [...p.taps, square];
  return {
    ...p,
    taps,
    phase: taps.length === orderOf(d, p).length ? "right" : "turn",
  };
}

/** Something was done that Reset would lose. */
export const hasMoves = (p: Play): boolean => p.round > 0 || p.taps.length > 0;

/** The ways a square board can be turned and mirrored. */
export const WAYS = 8;

/** Where each square of the level stands on the board turned `way`. */
export function turnedTo(size: number, way: number): number[] {
  return Array.from({ length: size * size }, (_, i) => {
    let x = i % size;
    let y = Math.floor(i / size);
    if (way >= 4) x = size - 1 - x;
    for (let k = 0; k < way % 4; k++) [x, y] = [size - 1 - y, x];
    return y * size + x;
  });
}

/** Another way than `way`, at random. */
export const otherWay = (way: number, random = Math.random): number =>
  (way + 1 + Math.floor(random() * (WAYS - 1))) % WAYS;
