import { hasStar, type RobotData } from "../../../core/types/robot-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import { colorOf, commandOf, type Film, type Frame, filmOf } from "./logic.ts";

// The pure part of the robot guide: a lesson per tab, each a made-up floor
// (not a level) that needs what the lesson is about, with its rules in words;
// what the hand taps; and the run, as CSS keyframes made from the game's own.

export type Lesson = {
  id: string;
  /** The tab. */
  name: DemoText;
  demo: RobotData;
  /** How long a command of the run takes (ms), with the rest after it. */
  step: number;
  text: DemoText;
  rules: readonly { codes: string[]; text: DemoText }[];
};

export const LESSONS: readonly Lesson[] = [
  {
    id: "basics",
    name: { en: "Basics", vi: "Cơ bản" },
    demo: {
      rows: [".B", "bb"],
      start: { x: 0, y: 1, dir: "e" },
      slots: [3],
      solution: [["F", "L", "F"]],
    },
    step: 440,
    text: {
      en: "Fill the slots, then press Run: the robot must take every star.",
      vi: "Xếp lệnh vào các ô, bấm Chạy để robot lấy hết sao.",
    },
    rules: [
      {
        codes: ["F"],
        text: {
          en: "Go one cell ahead; do not leave the floor.",
          vi: "Đi thẳng một ô, đừng để rơi khỏi sàn.",
        },
      },
      {
        codes: ["L", "R"],
        text: {
          en: "Turn left or right on the spot, without moving.",
          vi: "Quay trái hoặc phải tại chỗ, không đi.",
        },
      },
    ],
  },
  {
    id: "numbers",
    name: { en: "Numbers", vi: "Lệnh số" },
    demo: {
      rows: ["BB", "bB"],
      start: { x: 0, y: 1, dir: "e" },
      slots: [3, 2],
      solution: [
        ["2", "2", "2"],
        ["F", "L"],
      ],
    },
    step: 900,
    text: {
      en: "Each command 2 runs all of row 2: forward, then turn left.",
      vi: "Mỗi lệnh 2 chạy cả hàng 2: đi thẳng rồi rẽ trái.",
    },
    rules: [
      {
        codes: ["2"],
        text: {
          en: "Runs the whole row 2, then goes on.",
          vi: "Chạy hết hàng 2 rồi chạy tiếp lệnh sau.",
        },
      },
      {
        codes: ["F", "1"],
        text: {
          en: "In row 1, command 1 starts that row again.",
          vi: "Ở hàng 1, lệnh 1 chạy lại hàng đó từ đầu.",
        },
      },
    ],
  },
  {
    id: "colors",
    name: { en: "Colors", vi: "Lệnh màu" },
    demo: {
      rows: ["..B", "bbr"],
      start: { x: 0, y: 1, dir: "e" },
      slots: [3],
      solution: [["F", "rL", "1"]],
    },
    step: 900,
    text: {
      en: "The red turn only runs on red; on blue it is skipped.",
      vi: "Lệnh màu đỏ chỉ chạy ở ô đỏ, ô khác bỏ qua.",
    },
    rules: [
      {
        codes: ["1"],
        text: {
          en: "Command 1 starts row 1 again, so the row repeats.",
          vi: "Lệnh 1 chạy lại hàng 1, nên cả hàng lặp lại.",
        },
      },
      {
        codes: ["r", "b"],
        text: {
          en: "Tap a color for the slot, then its command.",
          vi: "Chọn màu cho ô trước, rồi chọn lệnh.",
        },
      },
      {
        codes: [""],
        text: {
          en: "Tap white to take the color off the slot.",
          vi: "Chọn màu trắng để bỏ màu của ô.",
        },
      },
    ],
  },
];

/** The tools the hand taps, as `data-tap`: a color comes before its command,
 * as the next slot is on after a command. Then Run. */
export const tapsOf = (d: RobotData): string[] => [
  ...d.solution
    .flat()
    .flatMap((code) => [colorOf(code) ?? [], commandOf(code)].flat()),
  "run",
];

/** The robot moves or turns this long (ms), then stands still until the next
 * command, so that there is time to see which one it was. */
const MOVE_MS = 400;

/** The run of a lesson, as the guide draws it. */
export type Scene = {
  taps: string[];
  /** The last tap gets a rest, in which the robot goes its way. */
  bands: readonly Band[];
  film: Film;
  ms: number;
  /** The stars, and when each is taken (ms from the start of the run). */
  stars: { x: number; y: number; at: number }[];
  /** Keyframes `<id>-move`, `-turn`, `-ring-<row>` and `-row-<row>`. */
  css: string;
};

export function sceneOf({ id, demo, step }: Lesson): Scene {
  const film = filmOf(demo, demo.solution);
  const { frames } = film;
  const n = frames.length - 1;
  const ms = n * step;
  const taps = tapsOf(demo);
  const to = taps.length - 1;
  const keyframes = (name: string, at: (i: number) => string) =>
    `@keyframes ${id}-${name} {${frames
      .map((_, i) => `${(100 * i) / n}% {${at(i)}}`)
      .join(" ")}}`;
  // Picture i stands from the end of its move to the start of the next one.
  const poses = (name: string, pose: (f: Frame) => string) =>
    `@keyframes ${id}-${name} {${frames
      .map((f, i) => {
        const from = Math.max(0, (i - 1) * step + MOVE_MS);
        return `${(100 * from) / ms}%, ${(100 * i) / n}% {transform: ${pose(f)}}`;
      })
      .join(" ")}}`;
  // The command that runs from picture i to the next; none at the end.
  const reads = (i: number) => frames[i + 1]?.at;
  const parts = demo.slots.flatMap((_, row) => [
    keyframes(`ring-${row}`, (i) => {
      // Row 1 keeps its ring on the number while another row runs.
      const last = frames
        .slice(0, i + 2)
        .filter((f) => f.at?.row === row)
        .at(-1);
      const on = reads(i) && (reads(i)?.row === row || row === 0);
      const seen = !on ? 0 : last?.skipped ? 0.3 : 1;
      return `opacity: ${seen}; transform: translateX(${last?.at?.slot ?? 0}px)`;
    }),
    keyframes(`row-${row}`, (i) => `opacity: ${reads(i)?.row === row ? 1 : 0}`),
  ]);
  return {
    taps,
    bands: [{ from: to, to, rest: ms }],
    film,
    ms,
    stars: demo.rows.flatMap((r, y) =>
      [...r].flatMap((_, x) => {
        if (!hasStar(demo.rows, x, y)) return [];
        const i = frames.findIndex((f) => f.taken.has(`${x} ${y}`));
        return { x, y, at: (i - 1) * step + 0.7 * MOVE_MS };
      }),
    ),
    css: [
      poses("move", (f) => `translate(${f.x}px, ${f.y}px)`),
      poses("turn", (f) => `rotate(${f.angle}deg)`),
      ...parts,
    ].join("\n"),
  };
}

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["F", "L", "R"],
    text: {
      en: "Forward, turn left, turn right",
      vi: "Đi thẳng, rẽ trái, rẽ phải",
    },
  },
  { keys: ["1", "2", "3"], text: { en: "Run that row", vi: "Chạy hàng đó" } },
  { keys: ["C"], text: { en: "Change the color", vi: "Đổi màu của lệnh" } },
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Choose a slot", vi: "Chọn ô" },
  },
  { keys: ["Backspace"], text: { en: "Empty the slot", vi: "Xoá lệnh" } },
  { keys: ["Enter"], text: { en: "Run or stop", vi: "Chạy hoặc dừng" } },
  { keys: ["S"], text: { en: "One step", vi: "Chạy từng bước" } },
];
