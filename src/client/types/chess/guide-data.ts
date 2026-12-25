import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Step } from "./logic.ts";

// The pure part of the chess guide: a small board the hand plays, one wrong
// check first, then the rules, each with a strip, how each piece moves, and
// the keys. No DOM, no i18n runtime.

/** Smaller than any level: mate in one move. */
export const DEMO = { rows: ["..k.", "....", "..KQ"], moves: 1 };
/** A check the king walks away from. */
export const WRONG: Step = { from: 11, to: 7 };
export const ESCAPE: Step = { from: 2, to: 1 };
export const RIGHT: Step = { from: 11, to: 6 };
/** The queen and its wrong square, the Undo button, the queen and its mate. */
export const TAPS = ["c11", "c7", "undo", "c11", "c6"];
/** The taps that make the wrong move and the mate. */
export const WRONG_TAP = 1;
export const RIGHT_TAP = 4;
/** The king's way out stands a while; so does the mate. */
export const RESTS: readonly Band[] = [
  { from: 1, to: 1, rest: 2300 },
  { from: 4, to: 4, rest: 700 },
];

/** `next`: the board after, drawn beside it. */
export type Strip = {
  rows: string[];
  next?: string[];
  mark?: "check" | "missed";
};

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "Check: your piece could take the king next.",
      vi: "Chiếu: quân bạn có thể ăn vua ở nước sau.",
    },
    strip: { rows: ["R..k"], mark: "check" },
  },
  {
    text: {
      en: "Checkmate: it is in check and nothing saves it.",
      vi: "Chiếu bí: vua bị chiếu và không còn cách đỡ.",
    },
    strip: { rows: ["k..", ".QK"], mark: "check" },
  },
  {
    text: {
      en: "No move, but not in check: a draw, not a win.",
      vi: "Không bị chiếu mà hết nước đi: chỉ là hòa.",
    },
    strip: { rows: ["k..", "..Q"], mark: "missed" },
  },
  {
    text: {
      en: "A pawn that reaches the last row becomes a queen.",
      vi: "Tốt tới hàng cuối thì thành hậu.",
    },
    strip: { rows: ["..", "P."], next: ["Q.", ".."] },
  },
];

/** How each piece moves: a board with it, and what it can take. */
export const PIECES: readonly { name: DemoText; rows: string[] }[] = [
  {
    name: { en: "King", vi: "Vua" },
    rows: [".....", ".....", "..K..", ".....", "....."],
  },
  {
    name: { en: "Queen", vi: "Hậu" },
    rows: [".....", ".....", "..Q..", ".....", "....."],
  },
  {
    name: { en: "Rook", vi: "Xe" },
    rows: [".....", ".....", "..R..", ".....", "....."],
  },
  {
    name: { en: "Bishop", vi: "Tượng" },
    rows: [".....", ".....", "..B..", ".....", "....."],
  },
  {
    name: { en: "Knight", vi: "Mã" },
    rows: [".....", ".....", "..N..", ".....", "....."],
  },
  {
    name: { en: "Pawn", vi: "Tốt" },
    rows: [".....", ".p.p.", "..P..", ".....", "....."],
  },
];

/** The instruction: whose pieces, and the goal. */
export const TEXT: DemoText = {
  en: "Play White: checkmate the black king in the moves you have.",
  vi: "Đi quân trắng, chiếu bí vua đen trong số nước cho sẵn.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move over the board", vi: "Di chuyển trên bàn" },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Pick a piece up, or put it down",
      vi: "Nhấc quân, hoặc đặt quân xuống",
    },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last move back", vi: "Lùi lại một nước" },
  },
];
