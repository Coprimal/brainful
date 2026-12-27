import {
  type Dir,
  type Maze,
  type MazeData,
  parseMaze,
  type State,
  startOf,
  step,
} from "../../../core/types/maze-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { type Gate, gateOf, hasClock } from "./logic.ts";

// The pure part of the maze guide: a made-up 5 x 3 maze, the moves of its
// one walk and the instruction. No DOM, no i18n runtime. The walk passes
// over the key, then through its door to the exit, never on a cell twice
// (the trace draws one stroke). The core parses the map and checks the
// walk, so the guide never shows a maze or a walk the game would refuse.
//   S . a # #
//   # # . # E
//   # # . . A

export const ROWS = ["S.a##", "##.#E", "##..A"];

/** The demo's maze (the test checks that the core accepts it). */
export const MAZE = parseMaze({ rows: ROWS }) as Maze;

/** Right to the key, down, right to the door, up onto the exit. */
export const MOVES = "RRDDRRU";

/** The cells walked: the start, then one cell per move (until a refusal). */
export function walkCells(maze: Maze, moves: string): [number, number][] {
  let state = startOf(maze);
  const cell = (i: number): [number, number] => [
    i % maze.w,
    Math.floor(i / maze.w),
  ];
  const out = [cell(state.at)];
  for (const c of moves) {
    const r = step(maze, state, c as Dir);
    if (!("state" in r)) break;
    state = r.state;
    out.push(cell(state.at));
  }
  return out;
}

export const PATH = walkCells(MAZE, MOVES);

/** The index in PATH of the key's cell: the hand holds it once past there. */
export const KEY_AT = PATH.findIndex(
  ([x, y]) => (MAZE.key[y * MAZE.w + x] ?? -1) >= 0,
);

/** The instruction: how to walk, and what a key does. */
export const TEXT: DemoText = {
  en: "Swipe or use arrow keys to walk. Keys open matching doors.",
  vi: "Vuốt hay bấm mũi tên để đi. Chìa mở cửa cùng màu.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk one step", vi: "Đi một bước" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "Walk one step too", vi: "Cũng để đi một bước" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Lùi lại một bước" },
  },
];

// ---- a level with a clock ----

/** What a level with a clock has; `ahead`: an hourglass that sets the clock to
 * more than 0, and a gate that opens later. */
export type Parts = {
  until: boolean;
  from: boolean;
  set: boolean;
  ahead: boolean;
  keys: boolean;
};

/** The parts of a level with a clock; null for any other, and for none. */
export function partsOf(data: unknown): Parts | null {
  const maze = parseMaze(data);
  if (!maze || !hasClock(maze)) return null;
  const has = (cells: number[], least = 0) => cells.some((n) => n >= least);
  return {
    until: has(maze.until),
    from: has(maze.from),
    set: has(maze.set),
    ahead: has(maze.from) && has(maze.set, 1),
    keys: has(maze.door),
  };
}

export const TABS: Record<"task" | "gates" | "glass", DemoText> = {
  task: { en: "Your task", vi: "Nhiệm vụ" },
  gates: { en: "Gates", vi: "Cổng" },
  glass: { en: "Hourglass", vi: "Đồng hồ cát" },
};

/** The idea of the game, before all else; `of`: only for a level with it. */
export const IDEAS: readonly {
  id: "you" | "clock" | "gate" | "glass" | "key";
  name: DemoText;
  text: DemoText;
}[] = [
  {
    id: "you",
    name: { en: "Your task", vi: "Nhiệm vụ" },
    text: {
      en: "You are the dot. Reach the flag to win.",
      vi: "Bạn là chấm tròn, tới được lá cờ là thắng.",
    },
  },
  {
    id: "clock",
    name: { en: "Clock", vi: "Đồng hồ" },
    text: {
      en: "Each step moves the clock on by 1.",
      vi: "Mỗi bước đi, đồng hồ tăng thêm 1.",
    },
  },
  {
    id: "gate",
    name: { en: "Gate", vi: "Cổng" },
    text: {
      en: "Open, it lets you through. Shut, it blocks the way.",
      vi: "Mở thì đi qua được, đóng thì chặn đường.",
    },
  },
  {
    id: "glass",
    name: { en: "Hourglass", vi: "Đồng hồ cát" },
    text: {
      en: "Step on it, and the clock goes to its number.",
      vi: "Bước lên thì đồng hồ chuyển thành số ghi ở đó.",
    },
  },
  {
    id: "key",
    name: { en: "Key", vi: "Chìa khóa" },
    text: {
      en: "Opens the door of its color, which blocks until then.",
      vi: "Mở cửa cùng màu, chưa có chìa thì cửa chặn đường.",
    },
  },
];

/** One moment of an animation; `refused`: the step that was not let in. */
export type Shot = {
  state: State;
  ms: number;
  refused?: Dir;
  isSolved?: boolean;
};

/** A walk from `state`, `ms` a step; longer where there is more to see. */
function shotsOf(maze: Maze, state: State, moves: string, ms: number): Shot[] {
  const out: Shot[] = [{ state, ms: 1400 }];
  let now = state;
  for (const c of moves) {
    const r = step(maze, now, c as Dir);
    if (!("state" in r)) {
      out.push({ state: now, refused: c as Dir, ms: 1300 });
      continue;
    }
    now = r.state;
    if (now.at === maze.exit)
      out.push({ state: now, isSolved: true, ms: 2800 });
    else out.push({ state: now, ms: (maze.set[now.at] ?? -1) < 0 ? ms : 1300 });
  }
  return out;
}

function demoOf(data: MazeData, moves: string, keys: boolean) {
  const maze = parseMaze(data) as Maze;
  return {
    data,
    maze,
    moves,
    keys,
    shots: shotsOf(maze, startOf(maze), moves, 550),
  };
}

// The gate shuts just as the walker comes to it; the hourglass is near by.
const DEMO_CLOCK = [{ set: 0 }, { until: 4 }];
/** For a level without a key and for one with it. */
export const DEMOS = [
  demoOf(
    { rows: ["S..#", "##.1", "E2.#"], clock: DEMO_CLOCK },
    "RRDDLURLDLL",
    false,
  ),
  demoOf(
    { rows: ["#S.a#", "###.1", "EA2.#"], clock: DEMO_CLOCK },
    "RRDDLURLDLLL",
    true,
  ),
] as const;

export const CLOCK_TEXT: DemoText = {
  en: "Swipe, tap the next cell or use the arrow keys to walk.",
  vi: "Vuốt, chạm ô bên cạnh hoặc bấm phím mũi tên để đi.",
};

// The gates of the other tabs: one of each kind, and an hourglass for both.
const UNTIL = { until: 3, from: -1 };
const FROM = { until: -1, from: 6 };
export type Kind = "until" | "from";
/** The gate of `kind` with the clock at `clock`: "0–2" or "5+". */
export const sampleGate = (kind: Kind, clock: number): Gate =>
  gateOf(kind === "until" ? UNTIL : FROM, clock) as Gate;
export const AHEAD = FROM.from - 1;

export const gateName = ({ label }: Gate): DemoText => ({
  en: `Gate ${label}`,
  vi: `Cổng ${label}`,
});

/** The steps that move the clock on in the tab on gates. */
export const LANE = parseMaze({ rows: ["S.....E"] }) as Maze;
export const LANE_SHOTS = shotsOf(LANE, startOf(LANE), "RRRRRR", 1100);

/** What is said from this number of the clock on, for a level with `of`: true
 * until the next one, so it never says what the clock shows now. */
export const GATE_SAYS: readonly {
  clock: number;
  of: readonly Kind[];
  text: DemoText;
}[] = [
  {
    clock: 0,
    of: ["until"],
    text: {
      en: "The clock is not past 2: gate 0–2 lets you through.",
      vi: "Đồng hồ chưa qua 2: cổng 0–2 mở, đi qua được.",
    },
  },
  {
    clock: 0,
    of: ["from"],
    text: {
      en: "The clock is below 5: gate 5+ blocks the way.",
      vi: "Đồng hồ chưa tới 5: cổng 5+ đóng, chặn đường.",
    },
  },
  {
    clock: 0,
    of: ["until", "from"],
    text: {
      en: "Up to 2, gate 0–2 is open and gate 5+ is shut.",
      vi: "Đồng hồ chưa qua 2: cổng 0–2 mở, cổng 5+ đóng.",
    },
  },
  {
    clock: UNTIL.until,
    of: ["until"],
    text: {
      en: "The clock is past 2: gate 0–2 shuts and blocks the way.",
      vi: "Đồng hồ đã qua 2: cổng 0–2 đóng lại, chặn đường.",
    },
  },
  {
    clock: AHEAD,
    of: ["from"],
    text: {
      en: "The clock has reached 5: gate 5+ opens and lets you through.",
      vi: "Đồng hồ đã tới 5: cổng 5+ mở ra, đi qua được.",
    },
  },
];

export const kindsOf = (parts: Parts): Kind[] =>
  (["until", "from"] as const).filter((kind) => parts[kind]);

export const gateSay = (kinds: readonly Kind[], clock: number) =>
  GATE_SAYS.filter(
    (s) => s.clock <= clock && s.of.every((kind) => kinds.includes(kind)),
  ).at(-1)?.text;

/** A rule with its picture: the clock or an hourglass, and gates. */
export type Rule = {
  text: DemoText;
  clock?: number;
  glass?: number;
  gates: readonly Gate[];
};

export function gateRulesOf(parts: Parts): Rule[] {
  const { until, from } = parts;
  const out: Rule[] = [];
  if (until)
    out.push({
      text: {
        en: "Gate 0–2 is open while the clock shows 0 to 2.",
        vi: "Cổng 0–2 mở khi đồng hồ chỉ từ 0 đến 2.",
      },
      clock: 2,
      gates: [sampleGate("until", 2)],
    });
  if (from)
    out.push({
      text: {
        en: "Gate 5+ is open once the clock shows 5 or more.",
        vi: "Cổng 5+ mở khi đồng hồ chỉ từ 5 trở lên.",
      },
      clock: AHEAD,
      gates: [sampleGate("from", AHEAD)],
    });
  const [en, vi] =
    until && from
      ? ["shuts or opens", "đóng hoặc mở"]
      : until
        ? ["shuts", "đóng"]
        : ["opens", "mở"];
  out.push({
    text: {
      en: `Number in the corner: steps until the gate ${en}.`,
      vi: `Số ở góc: còn bấy nhiêu bước nữa cổng ${vi}.`,
    },
    gates: kindsOf(parts).map((kind) => sampleGate(kind, 1)),
  });
  return out;
}

/** Too late for the gate at first: on over the hourglass, then through it. */
export const GLASS_LANE = parseMaze({
  rows: ["S1.2E"],
  clock: [{ set: 0 }, { until: UNTIL.until }],
}) as Maze;
export const GLASS_SHOTS = shotsOf(
  GLASS_LANE,
  { ...startOf(GLASS_LANE), clock: 5 },
  "RRRR",
  1300,
).map((shot) => ({ ...shot, ms: shot.ms + 600 }));

/** Before the hourglass, on it and after it: what is said. */
export const GLASS_SAYS: readonly DemoText[] = [
  {
    en: "The clock shows 5, so gate 0–2 is shut.",
    vi: "Đồng hồ chỉ 5 nên cổng 0–2 đang đóng.",
  },
  {
    en: "Onto the hourglass: the clock goes to 0, the gate opens.",
    vi: "Bước lên đồng hồ cát: đồng hồ về 0, cổng mở lại.",
  },
  {
    en: "The clock counts on from 0, in time for the gate.",
    vi: "Đồng hồ đếm tiếp từ 0, đi qua cổng vẫn kịp.",
  },
];

export function glassRulesOf({ ahead, until }: Parts): Rule[] {
  const out: Rule[] = [
    {
      text: {
        en: "An hourglass never blocks the way, and works every time.",
        vi: "Đồng hồ cát không chặn đường và dùng được nhiều lần.",
      },
      glass: 0,
      gates: [],
    },
  ];
  if (ahead)
    out.push({
      text: until
        ? {
            en: "A larger number opens gate 5+ sooner but shuts gate 0–2.",
            vi: "Số lớn giúp cổng 5+ mở sớm, nhưng khiến cổng 0–2 đóng.",
          }
        : {
            en: "A larger number opens gate 5+ sooner.",
            vi: "Số lớn giúp cổng 5+ mở sớm.",
          },
      glass: AHEAD,
      gates: [
        sampleGate("from", AHEAD),
        ...(until ? [sampleGate("until", AHEAD)] : []),
      ],
    });
  return out;
}
