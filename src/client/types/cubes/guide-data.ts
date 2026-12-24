import { answerOf, type Row } from "../../../core/types/cubes-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { APART, COUNTED, type, WHOLE } from "./logic.ts";

// The pure part of the cubes guide: a lesson for each kind of question, with a
// made-up building (not of a level) that the hand answers, and its rules. No
// DOM.

/** What the hand presses on the pad. */
export type Key = number | "check";

/** A step of a demo: a look at the building, or a press. */
type Act = { stage: number } | { key: Key };

export type Lesson = {
  id: string;
  /** The tab. */
  name: DemoText;
  row: Row;
  acts: readonly Act[];
  text: DemoText;
};

const [apart, counted] = [{ stage: APART }, { stage: COUNTED }];

export const LESSONS: readonly Lesson[] = [
  {
    id: "stack",
    name: { en: "Count", vi: "Đếm" },
    row: { kind: "stack", heights: ["22", "11"] },
    // 4 are in sight, two more are hidden.
    acts: [
      { key: 4 },
      { key: "check" },
      apart,
      counted,
      { key: 6 },
      { key: "check" },
    ],
    text: {
      en: "Count every cube, also the ones you cannot see.",
      vi: "Đếm mọi khối, cả những khối bạn không nhìn thấy.",
    },
  },
  {
    id: "missing",
    name: { en: "Fill up", vi: "Thiếu" },
    row: { kind: "missing", heights: ["21", "11"] },
    acts: [apart, counted, { key: 3 }, { key: "check" }],
    text: {
      en: "Find how many cubes the dashed box still needs.",
      vi: "Tìm xem hộp nét đứt còn thiếu mấy khối.",
    },
  },
  {
    id: "painted",
    name: { en: "Paint", vi: "Sơn" },
    row: { kind: "painted", heights: ["222", "222"], sides: 2 },
    acts: [apart, counted, { key: 4 }, { key: "check" }],
    text: {
      en: "Count only the cubes with that many painted sides.",
      vi: "Chỉ đếm những khối có đúng số mặt sơn đó.",
    },
  },
  {
    id: "drilled",
    name: { en: "Holes", vi: "Lỗ" },
    row: {
      kind: "drilled",
      size: 3,
      holes: [
        { axis: "x", a: 1, b: 1 },
        { axis: "y", a: 1, b: 1 },
      ],
    },
    acts: [apart, counted, { key: 2 }, { key: 2 }, { key: "check" }],
    text: {
      en: "Count the cubes that are left after drilling.",
      vi: "Đếm số khối còn lại sau khi khoan.",
    },
  },
];

export type Frame = {
  stage: number;
  typed: string;
  /** The key under the hand, and whether it is pressed. */
  key: Key;
  isDown?: boolean;
  /** A check that failed. */
  isWrong?: boolean;
  solved?: boolean;
  ms: number;
};

/** A lesson as it plays: the hand goes to a key, then presses it. */
export function framesOf({ row, acts }: Lesson): Frame[] {
  const answer = String(answerOf(row));
  const first = acts.find((a) => "key" in a);
  let now: Frame = {
    stage: WHOLE,
    typed: "",
    key: first && "key" in first ? first.key : "check",
    ms: 1500,
  };
  let over = false;
  const out = [now];
  const add = (next: Partial<Frame>) => {
    now = { ...now, isDown: false, ...next };
    out.push(now);
  };
  for (const act of acts) {
    if ("stage" in act) {
      add({ stage: act.stage, isWrong: false, ms: 1700 });
      continue;
    }
    const { key } = act;
    if (now.key !== key) add({ key, ms: 500 });
    if (key !== "check") {
      const typed = type(now.typed, key, over);
      over = false;
      add({ isDown: true, isWrong: false, typed, ms: 150 });
      add({ ms: 750 });
      continue;
    }
    add({ isDown: true, ms: 150 });
    over = true;
    if (now.typed === answer) add({ solved: true, ms: 2400 });
    else add({ isWrong: true, ms: 1600 });
  }
  return out;
}

/** The rules, in the order of their pictures (Guide.tsx). */
export const RULES = {
  under: {
    en: "No cube floats: under a cube there is always another.",
    vi: "Không khối nào lơ lửng: bên dưới luôn có khối khác.",
  },
  turn: {
    en: "Turn the board to look behind high towers.",
    vi: "Xoay bàn để nhìn phía sau các tháp cao.",
  },
  check: {
    en: "Check tells how many are right, not which.",
    vi: "Kiểm tra chỉ báo đúng mấy câu, không báo câu nào.",
  },
  go: {
    en: "Tap a number to go back to that question.",
    vi: "Chạm vào một số để quay lại câu đó.",
  },
  hint: {
    en: "A hint takes the building apart, layer by layer.",
    vi: "Gợi ý sẽ tách công trình ra thành từng tầng.",
  },
  box: {
    en: "The box is as wide, deep and high as the building.",
    vi: "Hộp rộng, sâu và cao vừa bằng công trình.",
  },
  gaps: {
    en: "Count the empty places above each tower.",
    vi: "Đếm các chỗ trống phía trên mỗi tháp.",
  },
  outside: {
    en: "Every outer side is painted, also the bottom.",
    vi: "Mọi mặt ngoài đều được sơn, cả mặt đáy.",
  },
  inside: {
    en: "Sides that touch another cube have no paint.",
    vi: "Mặt áp vào khối khác thì không có sơn.",
  },
  dots: {
    en: "After a second hint a dot marks the cubes that count.",
    vi: "Bấm gợi ý lần hai, dấu chấm đánh dấu khối được tính.",
  },
  through: {
    en: "A hole runs straight through to the other side.",
    vi: "Lỗ chạy thẳng, xuyên sang tận mặt bên kia.",
  },
  cross: {
    en: "Where holes cross they share a cube: take it once.",
    vi: "Chỗ hai lỗ cắt nhau chung một khối, chỉ trừ một lần.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["0", "…", "9"],
    text: { en: "Type the number", vi: "Gõ số" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Erase a digit", vi: "Xoá một chữ số" },
  },
  {
    keys: ["Enter"],
    text: {
      en: "Next empty question, or check",
      vi: "Tới câu còn trống, hoặc kiểm tra",
    },
  },
  {
    keys: ["←", "→"],
    text: { en: "Change the question", vi: "Đổi câu hỏi" },
  },
  {
    keys: ["Q", "E"],
    text: {
      en: "Turn the board left or right",
      vi: "Xoay bàn sang trái, phải",
    },
  },
  {
    keys: ["R", "F"],
    text: { en: "Turn the board up or down", vi: "Xoay bàn lên, xuống" },
  },
];
