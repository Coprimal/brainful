import { cellsOf } from "../../../core/pieces.ts";
import { boardOf, linesOf } from "../../../core/types/mirror-sim.ts";
import { type DemoTap, demoEnd } from "../../help/pieces-demo.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import { drawnLines, type Ends, endsOf, type MirrorData } from "./logic.ts";

// The pure part of the symmetry guide: what a mirror line is, a made-up board
// of two pieces with the taps that solve it, the rules in words.

export const DEMO: MirrorData = {
  w: 6,
  h: 4,
  pieces: [
    [".#", "##", "##"],
    [".##", "###"],
  ],
};
export const DEMO_SET = boardOf(DEMO);

export const STEPS: readonly DemoTap[] = [
  { id: "p0", k: 0, does: "pick" },
  { id: "c0", k: 0, does: "place", cell: [1, 1] },
  { id: "p1", k: 1, does: "pick" },
  { id: "p1", k: 1, does: "turn" },
  { id: "c1", k: 1, does: "place", cell: [3, 1] },
];
export const TAPS = STEPS.map((s) => s.id);
/** Time to see the line, once the last piece lies, before the check. */
export const BANDS: readonly Band[] = [
  { from: STEPS.length - 1, to: STEPS.length - 1, rest: 1200 },
];

/** The board once every tap is made, and its line. */
export const END = demoEnd(DEMO_SET, STEPS);
export const END_LINES = drawnLines(DEMO, END);

/** A picture with its mirror lines, on a board one cell larger all round. */
export type Example = { rows: string[]; lines: Ends[] };
const example = (...rows: string[]): Example => {
  const cells = cellsOf(rows);
  const size = [rows[0]?.length ?? 0, rows.length] as const;
  const around = cells.map(([x, y]) => [x + 1, y + 1] as const);
  const lines = linesOf(cells)
    .slice(0, 1)
    .map((line) => {
      const [x1, y1, x2, y2] = endsOf(around, line, [size[0] + 2, size[1] + 2]);
      return [x1 - 1, y1 - 1, x2 - 1, y2 - 1] as const;
    });
  return { rows, lines };
};

/** One shape whose halves match, and one whose halves do not. */
export const YES = example(".#.", "###", "#.#");
export const NO = example(".##", "##.", "##.");
/** The three ways a line can lie. */
export const WAYS = [
  example(".#.", "###"),
  example("#.", "##", "#."),
  example("##", "#."),
];

/** The instruction: the two ways to place a piece. */
export const TEXT: DemoText = {
  en: "Drag a piece, or tap it and then its place.",
  vi: "Kéo mảnh vào bàn, hoặc chạm mảnh rồi chạm chỗ đặt.",
};

export const RULES: Record<"line" | "turn" | "join" | "ways", DemoText> = {
  line: {
    en: "A mirror line splits a shape into two matching halves.",
    vi: "Trục đối xứng chia hình thành hai nửa như soi gương.",
  },
  turn: {
    en: "Tap a picked piece again to turn it.",
    vi: "Chạm lại mảnh đang chọn để xoay mảnh.",
  },
  join: {
    en: "Use every piece. They touch along sides, not only at corners.",
    vi: "Dùng hết các mảnh, chạm nhau theo cạnh, không chỉ ở góc.",
  },
  ways: {
    en: "One mirror line is enough: upright, flat or slanted.",
    vi: "Chỉ cần một trục đối xứng: đứng, ngang hoặc chéo.",
  },
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["1–4"],
    text: { en: "Pick the piece with that number", vi: "Chọn mảnh có số đó" },
  },
  {
    keys: ["R"],
    text: { en: "Turn the picked piece", vi: "Xoay mảnh đang chọn" },
  },
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move the picked piece", vi: "Di chuyển mảnh đang chọn" },
  },
  {
    keys: ["Enter"],
    text: { en: "Put it down", vi: "Đặt mảnh xuống" },
  },
  {
    keys: ["Delete"],
    text: { en: "Take the picked piece off", vi: "Lấy mảnh đang chọn ra" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Hoàn tác bước cuối" },
  },
];
