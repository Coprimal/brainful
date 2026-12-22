import { type Rect, rectOf } from "../../../core/rect.ts";
import type { Clue } from "../../../core/types/blocks-sim.ts";
import type { Kind } from "../../help/drag.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Locale } from "../../i18n";
import {
  type Block,
  blockAt,
  place,
  type Reason,
  reasons,
  removeAt,
} from "./logic.ts";

// The pure part of the blocks guide: the three rules, one row each, every row
// a tiny board of the game's cells with its numbers and a short caption. The
// hand plays each board as the game does: a drag draws a block (a block it
// overlaps goes), a tap on a block takes it away, a tap on an empty cell puts
// a 1 x 1 block down. Each board shows its own rule alone: the "one" board's
// wrong block holds two numbers (red), the "size" board's wrong block has the
// wrong size (red), the "cover" board fills its last empty cells. No DOM, no
// i18n runtime.

export type Rule = "one" | "size" | "cover";

/** A move: from cell (x0, y0) to cell (x1, y1); a tap when they are equal. */
export type Move = readonly [number, number, number, number];

export type Strip = {
  rule: Rule;
  w: number;
  h: number;
  clues: readonly Clue[];
  /** Blocks already on the board. */
  givens: readonly Rect[];
  /** The hand's moves, in order. */
  moves: readonly Move[];
};

export const STRIPS = [
  {
    rule: "one",
    w: 4,
    h: 1,
    clues: [
      { x: 0, y: 0, n: 2 },
      { x: 3, y: 0, n: 2 },
    ],
    givens: [],
    moves: [
      [0, 0, 3, 0],
      [1, 0, 1, 0],
      [0, 0, 1, 0],
      [3, 0, 2, 0],
    ],
  },
  {
    rule: "size",
    w: 3,
    h: 2,
    clues: [
      { x: 0, y: 0, n: 4 },
      { x: 2, y: 1, n: 2 },
    ],
    givens: [],
    moves: [
      [0, 0, 2, 0],
      [0, 0, 1, 1],
      [2, 0, 2, 1],
    ],
  },
  {
    rule: "cover",
    w: 4,
    h: 2,
    clues: [
      { x: 0, y: 1, n: 2 },
      { x: 1, y: 0, n: 4 },
      { x: 3, y: 0, n: 1 },
      { x: 3, y: 1, n: 1 },
    ],
    givens: [
      { x: 0, y: 0, w: 1, h: 2 },
      { x: 3, y: 0, w: 1, h: 1 },
    ],
    moves: [
      [1, 0, 2, 1],
      [3, 1, 3, 1],
    ],
  },
] as const satisfies readonly Strip[];

export const isTap = ([x0, y0, x1, y1]: Move) => x0 === x1 && y0 === y1;

/** The blocks after a move, as the game plays it. */
export function play(blocks: readonly Block[], m: Move): readonly Block[] {
  const [x0, y0, x1, y1] = m;
  if (isTap(m) && blockAt(blocks, x0, y0)) return removeAt(blocks, x0, y0);
  return place(blocks, rectOf({ x: x0, y: y0 }, { x: x1, y: y1 }));
}

/** The given blocks, tinted as the game would place them. */
export const givenBlocks = (s: Strip): Block[] =>
  s.givens.reduce<Block[]>((bs, r) => place(bs, r), []);

/** One move's outcome: every block after it, and the rule each breaks. */
export type Step = { blocks: readonly Block[]; reasons: (Reason | null)[] };

/** The strip's moves, played one after another. */
export function stepsOf(s: Strip): Step[] {
  let blocks: readonly Block[] = givenBlocks(s);
  return s.moves.map((m) => {
    blocks = play(blocks, m);
    return { blocks, reasons: reasons(s, blocks) };
  });
}

/** How many hand targets a move takes: a tap one, a drag two (its ends). */
const targetsOfMove = (m: Move) => (isTap(m) ? 1 : 2);

/** The strip's target (local index) at which each move lands. */
export function landsOf(s: Strip): number[] {
  let at = -1;
  return s.moves.map((m) => {
    at += targetsOfMove(m);
    return at;
  });
}

/**
 * A block the hand puts down: shown from the landing of target `after` until
 * the landing of target `until` (none: it stays), local target indexes. `err`:
 * it breaks a rule.
 */
export type Piece = Block & { err: boolean; after: number; until?: number };

/** The blocks each strip's moves put down, with when they show. */
export function piecesOf(s: Strip): Piece[] {
  const lands = landsOf(s);
  // The game keeps a block's object while it stays on the board.
  const shown = new Map<Block, Piece>();
  const out: Piece[] = [];
  let blocks: readonly Block[] = givenBlocks(s);
  s.moves.forEach((m, j) => {
    const next = play(blocks, m);
    const at = lands[j] ?? 0;
    for (const [b, p] of shown)
      if (!next.includes(b)) {
        p.until = at;
        shown.delete(b);
      }
    for (const b of next)
      if (!blocks.includes(b)) {
        const p = { ...b, err: reasons(s, [b])[0] !== null, after: at };
        shown.set(b, p);
        out.push(p);
      }
    blocks = next;
  });
  return out;
}

export type Target = { id: string; x: number; y: number; kind: Kind };

/** The hand's targets on strip k, in order: a tap's cell, or a drag's two
 * ends (the hand stays down between them). */
export function targetsOf(s: Strip, k: number): Target[] {
  return s.moves.flatMap((m, j): Target[] => {
    const [x0, y0, x1, y1] = m;
    if (isTap(m)) return [{ id: `r${k}m${j}`, x: x0, y: y0, kind: "tap" }];
    return [
      { id: `r${k}m${j}a`, x: x0, y: y0, kind: "start" },
      { id: `r${k}m${j}b`, x: x1, y: y1, kind: "end" },
    ];
  });
}

/** The index of each row's first target. */
export const FIRST_TARGET = STRIPS.map((_, k) =>
  STRIPS.slice(0, k).reduce((sum, s, i) => sum + targetsOf(s, i).length, 0),
);

/** Every target in order, over all rows. */
export const TARGETS: readonly Target[] = STRIPS.flatMap((s, k) =>
  targetsOf(s, k),
);

/** The target ids in order. */
export const TAPS: readonly string[] = TARGETS.map((t) => t.id);

/** Each target's kind, in order. */
export const KINDS: readonly Kind[] = TARGETS.map((t) => t.kind);

/** One band per row: lit from the glide to its first cell until its last
 * move lands. */
export const BANDS: readonly Band[] = STRIPS.map((s, k) => ({
  from: FIRST_TARGET[k] ?? 0,
  to: (FIRST_TARGET[k] ?? 0) + targetsOf(s, k).length - 1,
}));

/** Each rule in a few words, next to its board. */
export const RULE_TEXT: Record<Locale, Record<Rule, string>> = {
  en: {
    one: "Each block holds exactly one number",
    size: "The number is the block's size in cells",
    cover: "Blocks cover every cell",
  },
  vi: {
    one: "Mỗi khối chứa đúng một số",
    size: "Số bằng số ô của khối",
    cover: "Các khối phủ kín mọi ô",
  },
};

/** The instruction under the demo: how to draw and remove a block. */
export const TEXT: DemoText = {
  en: "Drag across cells to draw a block; tap one to remove it.",
  vi: "Kéo qua các ô để vẽ khối; chạm vào khối để xoá.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between cells", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Pick one corner, then the opposite one",
      vi: "Chọn một góc, rồi góc đối diện",
    },
  },
  {
    keys: ["Backspace", "Delete"],
    text: { en: "Remove the block", vi: "Xoá khối" },
  },
  {
    keys: ["Esc"],
    text: { en: "Cancel the corner", vi: "Huỷ góc đã chọn" },
  },
];
