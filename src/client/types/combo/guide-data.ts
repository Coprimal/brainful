import { beside, DIRS, topOf as heightIn } from "../../../core/room.ts";
import {
  type ComboData,
  gameOf,
  type Hall,
  hallOf,
  levelProblem,
  MECHANICS,
  type Mechanic,
  mechanicsOf,
  type State,
} from "../../../core/types/combo-sim.ts";
import { stateOf } from "../../board/room.ts";
import type { Dir } from "../../board/steps.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";
import { type Came, cameOf, cellOf, facingOf } from "./logic.ts";

// The pure part of the Challenge Rooms guide: for each mechanic a made-up room
// (not a level) with the play of the hand, and its rules with a small room each;
// then the rules for two mechanics that meet. No DOM.

/**
 * `came`: the move that led here; `bump`: one that can't be made. `tap`: the
 * cell under the hand and how high it is there; `isPress`: on a button in the
 * middle of it.
 */
export type Frame = {
  state: State;
  moves: string;
  dir: Dir;
  came: Came | null;
  bump?: string;
  tap: { cell: number; z: number; isPress: boolean };
  solved?: boolean;
  ms: number;
};

/** The item of a thing that has a number, and whether it has a button. */
const THINGS: Partial<Record<Mechanic, { kind: string; isPress: boolean }>> = {
  rails: { kind: "block", isPress: false },
  wheel: { kind: "hub", isPress: true },
};

/** Where the hand taps for `letter`; `came` is null when it is refused. */
function tapOf(hall: Hall, state: State, letter: string, came: Came | null) {
  const from = (came?.before ?? state).walkers[0]?.cell ?? 0;
  const dir = DIRS.find((d) => d === letter);
  const thing = hall.taps.find((tap) => tap.letter === letter);
  const { kind, isPress } = (thing && THINGS[thing.mechanic]) ?? {
    kind: "",
    isPress: false,
  };
  const cell = came?.move.uses.includes("wind")
    ? (state.walkers[0]?.cell ?? 0)
    : dir
      ? beside(hall, from, dir)
      : cellOf(hall, state, `${kind} ${thing?.n}`);
  return {
    cell,
    z: heightIn({ ground: [...state.floor] }, state.boxes, cell),
    isPress,
  };
}

/** `play`: the letters of the hand, one with `!` before it is refused. */
function framesOf(hall: Hall, play: string): Frame[] {
  let state = gameOf(hall).start;
  let moves = "";
  const { cell, z } = state.walkers[0] ?? { cell: 0, z: 0 };
  const start = { cell, z, isPress: false };
  const out: Frame[] = [
    { state, moves, dir: "D", came: null, tap: start, ms: 900 },
  ];
  for (const press of play.match(/!?./g) ?? []) {
    const letter = press.slice(-1);
    const came = press === letter ? cameOf(hall, state, letter) : null;
    if (came) {
      state = came.move.state;
      moves += letter;
    }
    out.push({
      state,
      moves,
      dir: facingOf(hall, moves),
      came,
      tap: tapOf(hall, state, letter, came),
      ...(came
        ? { ms: came.move.isUse ? 1300 : 900 }
        : { bump: letter, ms: 1500 }),
    });
  }
  // The check comes once the last move is over, not on top of it.
  const last = out[out.length - 1] as Frame;
  return [...out, { ...last, came: null, solved: true, ms: 2400 }];
}

/** A rule and its picture, seen from where the room starts. */
export type Rule = {
  text: DemoText;
  data: ComboData;
  /** What the walker, who starts on `S`, has done. */
  moves?: string;
  /** The walker is left out. */
  isEmpty?: boolean;
  /** Whether the ways of the glides show, as in the game. */
  hasWays?: boolean;
  /** On row `y`, else on the first one. */
  signs?: readonly (Sign & { y?: number })[];
};

/** The room of a rule's picture, and where all is in it. */
export function pictureOf({ data, moves = "" }: Rule) {
  const hall = hallOf(data);
  return { hall, state: stateOf(gameOf(hall), moves) };
}

/** One tab: a demo of its own and what goes with it. */
export type Lesson = {
  name: DemoText;
  hall: Hall;
  frames: readonly Frame[];
  /** The instruction: one short sentence under the demo. */
  text: DemoText;
  rules: readonly Rule[];
};

const lesson = ({
  data,
  play,
  ...rest
}: Omit<Lesson, "hall" | "frames"> & {
  data: ComboData;
  play: string;
}): Lesson => {
  const hall = hallOf(data);
  return { ...rest, hall, frames: framesOf(hall, play) };
};

/** A turntable alone, with arms to the back and to the left. */
const TABLE = {
  ground: ["...", "...", "..."],
  wheels: [{ x: 1, y: 1, middle: 0, arms: "1--1" }],
};
/** A turntable with one arm, and a column of cells to its right. */
const tableWith = (items: string[], arms: string): ComboData => ({
  ground: ["...0", "...0", "...0"],
  items,
  wheels: [{ x: 1, y: 1, middle: 0, arms }],
});

/** A mechanic without a lesson has no tab. */
const LESSONS: Partial<Record<Mechanic, Lesson>> = {
  spring: lesson({
    name: { en: "Springs", vi: "Lò xo" },
    // The block is too high to climb: that is what the spring is for.
    data: { ground: ["30", "00"], items: ["FS", "^."] },
    play: "!LDL",
    text: {
      en: "Let the springs throw you up, and reach the flag.",
      vi: "Nhờ lò xo hất lên cao để tới được lá cờ.",
    },
    rules: [
      {
        text: {
          en: "Step onto a spring: it throws you one cell its way.",
          vi: "Bước lên lò xo: nó hất bạn một ô theo mũi tên.",
        },
        data: { ground: ["000"], items: ["S>."] },
        signs: [{ kind: "go", from: [1.5, 0.4], to: [2.5, 0.2] }],
      },
      {
        text: {
          en: "It throws you up to three steps higher, or down.",
          vi: "Nó hất bạn lên tối đa ba bậc, hoặc xuống dưới.",
        },
        data: { ground: ["300"], items: [".<S"] },
        signs: [{ kind: "go", from: [1.4, 0.4], to: [0.6, 3.2] }],
      },
    ],
  }),
  wind: lesson({
    name: { en: "Fans", vi: "Quạt" },
    data: { ground: ["0200", "0000"], items: [".F.W", ".S.."] },
    play: "!URRUL",
    text: {
      en: "Glide and use the fans, then land on the flag.",
      vi: "Lượn và nhờ quạt nâng, rồi đáp xuống cờ.",
    },
    rules: [
      {
        text: {
          en: "On foot: level, one step up, or one step down.",
          vi: "Đi bộ: đi ngang, lên hoặc xuống một bậc.",
        },
        data: { ground: ["013"], items: [".S."] },
        signs: [
          { kind: "yes", at: 0, z: 0 },
          { kind: "no", at: 2, z: 3 },
        ],
      },
      {
        text: {
          en: "Off a higher edge you glide down the dashes; tap their end.",
          vi: "Từ mép cao hơn, bạn lượn theo nét đứt. Chạm chỗ đáp.",
        },
        data: { ground: ["3003"], items: ["S..."] },
        hasWays: true,
      },
      {
        text: {
          en: "A fan lifts you three steps: glide any way from there.",
          vi: "Quạt nâng bạn ba bậc, rồi lượn hướng nào cũng được.",
        },
        data: { ground: ["0000"], items: ["S.W."] },
        moves: "RR",
        hasWays: true,
      },
    ],
  }),
  wheel: lesson({
    name: { en: "Turntable", vi: "Bàn xoay" },
    // Two steps up is too high, so the way is over the turntable.
    data: {
      ground: ["1113", "...1", "...1", "...1"],
      items: ["..S.", "....", "....", "...F"],
      wheels: [{ x: 1, y: 2, middle: 0, arms: "1--1" }],
    },
    play: "!RLD1RD",
    text: {
      en: "Turn the turntable to make a way, and reach the flag.",
      vi: "Xoay bàn xoay để mở đường, rồi tới lá cờ.",
    },
    rules: [
      {
        text: {
          en: "Tap the button: the turntable turns a quarter, from anywhere.",
          vi: "Chạm nút giữa, đứng đâu cũng được: bàn quay một phần tư.",
        },
        data: { ...TABLE, items: [".S.", "...", "..."] },
        isEmpty: true,
      },
      {
        text: {
          en: "Stand on it and it carries you along.",
          vi: "Đứng trên bàn xoay thì nó chở bạn đi cùng.",
        },
        data: { ...TABLE, items: [".S.", "...", "..."] },
      },
      {
        text: {
          en: "Tap an arm or the middle beside you to step there.",
          vi: "Chạm tay đỡ hoặc ô giữa ngay cạnh để bước sang.",
        },
        data: {
          ground: ["...1", "...1", "...1"],
          items: ["....", "...S", "...."],
          wheels: [{ x: 1, y: 1, middle: 0, arms: "-1-1" }],
        },
        signs: [{ kind: "yes", at: 2, z: 1, y: 1 }],
      },
    ],
  }),
  rails: lesson({
    name: { en: "Rails", vi: "Ray" },
    // The first tap moves nothing: the walker stands on the rail.
    data: {
      ground: ["200", "000", "000"],
      items: ["F.S", "...", "..."],
      rails: [{ x: 1, y: 2, z: 0, dir: "U", len: 2 }],
    },
    play: "L!1DD1L",
    text: {
      en: "Move the blocks along their rails, but never stand in the way.",
      vi: "Cho các khối chạy trên ray, nhưng đừng đứng chắn đường.",
    },
    rules: [
      {
        text: {
          en: "Tap a block: it goes to the other end of its rail.",
          vi: "Chạm một khối để nó chạy sang đầu ray bên kia.",
        },
        data: {
          ground: ["000"],
          items: ["S.."],
          rails: [{ x: 0, y: 0, z: 0, dir: "R", len: 2 }],
        },
        isEmpty: true,
      },
      {
        text: {
          en: "Tap a block beside you to step on; its rail sends it.",
          vi: "Khối bên cạnh: chạm để bước lên, chạm ray để nó chạy.",
        },
        data: {
          ground: ["000"],
          items: ["S.."],
          rails: [{ x: 1, y: 0, z: 0, dir: "R", len: 1 }],
        },
        signs: [
          { kind: "yes", at: 1, z: 1 },
          { kind: "yes", at: 2, z: 0 },
        ],
      },
      {
        text: {
          en: "Tap the block under you: it carries you along, or up.",
          vi: "Chạm khối dưới chân: nó chở bạn sang ngang hoặc lên cao.",
        },
        data: {
          ground: ["00"],
          items: ["S."],
          rails: [{ x: 0, y: 0, z: 0, dir: "^", len: 1 }],
        },
      },
    ],
  }),
  sink: lesson({
    name: { en: "Soft ground", vi: "Đất lún" },
    data: {
      ground: ["222", "200"],
      items: ["S.F", ".G."],
      soft: [".#.", "..."],
    },
    play: "RD!LUR",
    text: {
      en: "Leave a cell with dots and it sinks. It becomes a step.",
      vi: "Rời ô có chấm thì nó lún xuống, thành bậc để leo.",
    },
    rules: [
      {
        text: {
          en: "Only cells with dots sink: one step each time you leave.",
          vi: "Chỉ ô có chấm mới lún: một bậc mỗi lần bạn rời.",
        },
        data: { ground: ["222"], items: ["S.."], soft: [".#."] },
        moves: "RR",
        signs: [{ kind: "move", from: [1.5, 2.6], to: [1.5, 1.5] }],
      },
      {
        text: {
          en: "The dots tell how many steps it can still sink.",
          vi: "Số chấm cho biết ô còn lún được mấy bậc.",
        },
        data: { ground: ["3210"], items: ["S..."], soft: ["####"] },
        isEmpty: true,
      },
    ],
  }),
};

/** How one walks without wings; with a fan its own lesson tells. */
const ON_FOOT: Rule = {
  text: {
    en: "Climb one step up at most, or drop from any height.",
    vi: "Chỉ leo được một bậc, nhảy xuống thì cao mấy cũng được.",
  },
  data: { ground: ["103"], items: [".S."] },
  signs: [
    { kind: "yes", at: 0, z: 1 },
    { kind: "no", at: 2, z: 3 },
  ],
};

const MAX_TOGETHER = 3;

/** What happens where two mechanics meet, the most surprising first. */
const TOGETHER: readonly (Rule & { pair: readonly Mechanic[] })[] = [
  {
    pair: ["wind", "wheel"],
    text: {
      en: "Between the arms of a turntable are gaps: you can glide across a gap, but not land in it.",
      vi: "Giữa các tay đỡ của bàn xoay là chỗ trống: bạn lượn qua được, nhưng không đáp xuống đó được.",
    },
    data: tableWith([".S..", "....", "...."], "2---"),
    hasWays: true,
  },
  {
    pair: ["spring", "wheel"],
    text: {
      en: "Where a spring points at a turntable, turn an arm in front of its arrow first: into a gap it won't throw you.",
      vi: "Khi lò xo hướng về bàn xoay, hãy xoay một tay đỡ tới trước mũi tên. Có vậy nó mới hất bạn lên.",
    },
    data: tableWith(["....", "...<", "...S"], "-1--"),
    isEmpty: true,
    signs: [{ kind: "go", from: [3.5, 0.3], to: [2.4, 1.15], y: 1 }],
  },
  {
    pair: ["spring", "wind"],
    text: {
      en: "When a spring throws you off a high edge, you fall straight down: you can't glide.",
      vi: "Khi lò xo hất bạn ra khỏi mép cao, bạn rơi thẳng xuống chứ không lượn được.",
    },
    data: { ground: ["2200"], items: ["S>.."] },
    signs: [{ kind: "go", from: [1.5, 2.4], to: [2.5, 0.2] }],
  },
  {
    pair: ["wind", "sink"],
    text: {
      en: "A cell with dots sinks each time you leave it, also when you glide away.",
      vi: "Ô có chấm lún một bậc mỗi khi bạn rời nó, kể cả khi bạn lượn đi.",
    },
    data: { ground: ["1000"], items: ["..S."], soft: ["#..."] },
    signs: [
      { kind: "move", from: [0.4, 1.9], to: [0.4, 1.1] },
      { kind: "go", from: [0.9, 1.6], to: [2.2, 1.2] },
    ],
  },
  {
    pair: ["spring", "rails"],
    text: {
      en: "Move a block in front of the spring's arrow, then step onto the spring: it throws you on top of the block.",
      vi: "Cho khối chạy tới trước mũi tên của lò xo, rồi bước lên lò xo: nó hất bạn lên nóc khối.",
    },
    data: {
      ground: ["0000"],
      items: ["S>.."],
      rails: [{ x: 2, y: 0, z: 1, dir: "R", len: 1 }],
    },
    signs: [{ kind: "go", from: [1.4, 0.4], to: [2.4, 2.2] }],
  },
];

/** The title of these rules. */
export const TITLE: DemoText = { en: "Together", vi: "Kết hợp" };

/** What always shows above the tabs, and what more where there are gems. */
export const NEEDED: DemoText = {
  en: "To reach the flag, you need every kind of thing here.",
  vi: "Phải dùng đủ mọi loại đồ trong phòng mới tới được cờ.",
};
export const GEMS: DemoText = {
  en: "Take every gem first.",
  vi: "Lấy hết ngọc trước.",
};

/** What the guide tells of when there is no level. */
const USUAL: readonly Mechanic[] = ["wheel", "rails", "sink", "wind"];

/** What the guide shows for a level: only what is in its room. */
export function guideOf(data: unknown): {
  lessons: readonly Lesson[];
  together: readonly Rule[];
  hasGems: boolean;
} {
  const level =
    levelProblem(data) === undefined ? (data as ComboData) : undefined;
  const mechanics = level
    ? mechanicsOf(level)
    : MECHANICS.filter((m) => USUAL.includes(m));
  const lessons = mechanics.flatMap((m) => LESSONS[m] ?? []);
  const [first, ...rest] = lessons;
  return {
    lessons:
      first && !mechanics.includes("wind")
        ? [{ ...first, rules: [...first.rules, ON_FOOT] }, ...rest]
        : lessons,
    together: TOGETHER.filter(({ pair }) =>
      pair.every((m) => mechanics.includes(m)),
    ).slice(0, MAX_TOGETHER),
    hasGems: level?.items.join("").includes("G") ?? true,
  };
}

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk or glide that way", vi: "Đi hoặc lượn hướng đó" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "The same as the arrows", vi: "Giống các phím mũi tên" },
  },
  {
    keys: ["1", "2", "3"],
    text: { en: "Use the thing with that number", vi: "Dùng thứ mang số đó" },
  },
  {
    keys: ["Q", "E"],
    text: {
      en: "Turn the board left or right",
      vi: "Xoay bàn chơi sang trái, phải",
    },
  },
  {
    keys: ["R", "F"],
    text: { en: "Turn the board up or down", vi: "Xoay bàn chơi lên, xuống" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Lùi lại một bước" },
  },
];
