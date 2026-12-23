import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";

// The pure part of the flags guide: a tab for each way of playing, with a
// short round the hand plays, then the rules and the keys. No DOM, no i18n
// runtime.

/** One country asked: the four answers as they stand, and the one tapped. */
export type Stage = { ask: string; answers: readonly string[]; tap: string };
export type Lesson = {
  show: "name" | "flag";
  name: DemoText;
  text: DemoText;
  /** The first one is answered wrong, so its country comes back. */
  stages: readonly Stage[];
};

export const LESSONS: readonly Lesson[] = [
  {
    show: "name",
    name: { en: "Pick the flag", vi: "Chọn lá cờ" },
    text: {
      en: "You see a country's name. Tap its flag.",
      vi: "Bạn thấy tên nước. Hãy chạm lá cờ của nước đó.",
    },
    stages: [
      { ask: "jp", answers: ["ca", "kr", "jp", "br"], tap: "kr" },
      { ask: "vn", answers: ["vn", "fr", "gr", "us"], tap: "vn" },
      { ask: "jp", answers: ["br", "jp", "kr", "ca"], tap: "jp" },
    ],
  },
  {
    show: "flag",
    name: { en: "Pick the name", vi: "Chọn tên nước" },
    text: {
      en: "You see a flag. Tap the name of its country.",
      vi: "Bạn thấy một lá cờ. Hãy chạm tên nước của nó.",
    },
    stages: [
      { ask: "ca", answers: ["br", "ch", "ca", "us"], tap: "ch" },
      { ask: "it", answers: ["fr", "it", "gr", "jp"], tap: "it" },
      { ask: "ca", answers: ["ca", "us", "br", "ch"], tap: "ca" },
    ],
  },
];

/** The countries of a demo's round, each once. */
export const countriesOf = ({ stages }: Lesson): string[] => [
  ...new Set(stages.map(({ ask }) => ask)),
];

export const TAPS = ["0", "1", "2"];
/** How long a pick stays marked before the next country comes (ms). */
export const STAYS = [1500, 900] as const;
/** The next country stands a moment before the hand goes on. */
export const RESTS: readonly Band[] = STAYS.map((ms, i) => ({
  from: i,
  to: i,
  rest: ms + 300,
}));

/** The pictures beside the rules. */
export type Strip = "back" | "all" | "clock";

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "After a wrong pick, that country comes back at the end.",
      vi: "Chọn sai thì cuối lượt, nước đó được hỏi lại.",
    },
    strip: "back",
  },
  {
    text: {
      en: "You win once every country has been picked right.",
      vi: "Chọn đúng hết các nước là thắng.",
    },
    strip: "all",
  },
  {
    text: {
      en: "Medium and hard rounds are against the clock.",
      vi: "Màn vừa và khó có giới hạn thời gian.",
    },
    strip: "clock",
  },
];

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["1", "2", "3", "4"],
    text: { en: "Pick that answer", vi: "Chọn đáp án đó" },
  },
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move among the answers", vi: "Di chuyển giữa các đáp án" },
  },
  {
    keys: ["Enter"],
    text: { en: "Pick the framed one", vi: "Chọn đáp án có viền" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Back to the last country", vi: "Quay lại nước vừa xong" },
  },
];
