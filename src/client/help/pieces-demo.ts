import type { Cell, PieceSet } from "../../core/pieces.ts";
import { fitOver, type Play, put, startOf, turn } from "../board/pieces.ts";

// The pure part of a guide's demo of laying pieces (PiecesDemo.tsx). The
// board's own logic places and turns the pieces, so a guide never shows a
// step the game would refuse.

/** What each tap does: picks a piece, turns the picked one, or places it so
 * that it covers `cell`. `id` is the target's `data-tap`: `p<k>` for piece k
 * in the tray, any other for a place. */
export type DemoTap = { id: string; k: number } & (
  | { does: "pick" | "turn" }
  | { does: "place"; cell: Cell }
);

/** The board once every tap is made. */
export const demoEnd = (d: PieceSet, taps: readonly DemoTap[]): Play =>
  taps.reduce((play, s) => {
    if (s.does === "turn") return turn(d, play, s.k);
    if (s.does !== "place") return play;
    return put(play, s.k, fitOver(d, play, s.k, s.cell));
  }, startOf(d));
