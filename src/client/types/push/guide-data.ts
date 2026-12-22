import {
  type Board,
  type Dir,
  parseBoard,
  type State,
  startOf,
  step,
} from "../../../core/types/push-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the crates guide: a made-up 4 x 3 board, the moves that
// solve it, the rules in words with a tiny board each, and the instruction.
// The core replays the moves, so the guide never shows a play the game would
// refuse. Up to the crate and push it right, then round and push it up.
//   # # . #
//   @ B _ _
//   # _ _ _

export const ROWS = ["##.#", "@B  ", "#   "];

/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseBoard({ rows: ROWS }) as Board;

/** Push right, down, right, push up onto the spot. */
export const MOVES = "RDRU";

/** The state at the start and after each move (until a refusal). */
export const STATES: State[] = [startOf(BOARD)];
for (const c of MOVES) {
  const r = step(BOARD, STATES[STATES.length - 1] as State, c as Dir);
  if (!("state" in r)) break;
  STATES.push(r.state);
}

/** The cells walked, one per state. */
export const PATH = STATES.map((s): [number, number] => [
  s.at % BOARD.w,
  Math.floor(s.at / BOARD.w),
]);

/** What can't be done, each with a row of cells: the player walks right. */
export const LIMITS: readonly { row: string; text: DemoText }[] = [
  {
    row: "@BB",
    text: {
      en: "Two crates in a row do not move.",
      vi: "Hai thùng liền nhau thì không đẩy được.",
    },
  },
  {
    row: "@B#",
    text: {
      en: "A crate against a wall does not move.",
      vi: "Thùng chạm tường thì không đẩy tiếp được.",
    },
  },
];

/** The instruction: what to do, and what can't be undone by walking. */
export const TEXT: DemoText = {
  en: "Push every crate onto a spot. You cannot pull.",
  vi: "Đẩy mọi thùng vào ô đánh dấu. Không kéo được thùng.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk one step, or push", vi: "Đi một bước, hoặc đẩy" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "Walk or push too", vi: "Cũng để đi hoặc đẩy" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Lùi lại một bước" },
  },
];
