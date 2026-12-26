import { beside, DIRS, topOf as heightIn } from "../../../core/room.ts";
import {
  type Box,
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
import { type Came, cameOf, cellOf, facingOf, forceOf } from "./logic.ts";

// The pure part of the Challenge Rooms guide: for each mechanic a made-up room
// (not a level) with the play of the hand, and its rules with a small room each;
// then the rules for two mechanics that meet. No DOM.

/**
 * Where the hand is on a cell, `z` steps up: at its `front`, clear of what
 * stands there, on a `button` in its middle, on the `side` of the crate there,
 * or in the `air`, on an arrow of the magnet.
 */
type Tap = { cell: number; z: number; on: "front" | "button" | "side" | "air" };

/** `came`: the move that led here; `bump`: one that can't be made. */
export type Frame = {
  state: State;
  moves: string;
  dir: Dir;
  came: Came | null;
  bump?: string;
  tap: Tap;
  solved?: boolean;
  ms: number;
};

const onTop = (
  { floor, boxes }: State,
  cell: number,
  on: Tap["on"] = "front",
): Tap => ({ cell, z: heightIn({ ground: [...floor] }, boxes, cell), on });

/** Before it moves: the hand does not go with the crate. */
const onSide = (_hall: Hall, _now: State, { boxes }: State, n: number): Tap => {
  const { cell, z } = boxes[n] as Box;
  return { cell, z, on: "side" };
};

/** Where thing `n` of a mechanic is tapped. */
const THINGS: Partial<
  Record<Mechanic, (hall: Hall, now: State, before: State, n: number) => Tap>
> = {
  bubble: onSide,
  rewind: onSide,
  rails: (hall, now, _, n) => onTop(now, cellOf(hall, now, `block ${n}`)),
  wheel: (hall, now, _, n) =>
    onTop(now, cellOf(hall, now, `hub ${n}`), "button"),
};

/** On the one piece of metal of a demo; beside the walker on its first arrow. */
function onMetal(hall: Hall, before: State, from: number, dir: Dir): Tap {
  const { cell, z } = before.boxes[0] as Box;
  return beside(hall, from, dir) === cell
    ? { cell: beside(hall, cell, dir), z, on: "air" }
    : onTop(before, cell);
}

/** Where the hand taps for `letter`; `came` is null when it is refused. */
function tapOf(hall: Hall, now: State, letter: string, came: Came | null) {
  const before = came?.before ?? now;
  const from = before.walkers[0]?.cell ?? 0;
  const force = forceOf(letter);
  if (force) return onMetal(hall, before, from, force);
  if (came?.move.uses.includes("wind"))
    return onTop(now, now.walkers[0]?.cell ?? 0);
  const dir = DIRS.find((d) => d === letter);
  if (dir) return onTop(before, beside(hall, from, dir));
  const { mechanic, n = 0 } = hall.taps.find((t) => t.letter === letter) ?? {};
  const tap = mechanic && THINGS[mechanic]?.(hall, now, before, n);
  return tap ?? onTop(now, from);
}

/** `play`: the letters of the hand, one with `!` before it is refused. */
function framesOf(hall: Hall, play: string): Frame[] {
  let state = gameOf(hall).start;
  let moves = "";
  const { cell, z } = state.walkers[0] ?? { cell: 0, z: 0 };
  const start: Tap = { cell, z, on: "front" };
  const out: Frame[] = [
    { state, moves, dir: "D", came: null, tap: start, ms: 900 },
  ];
  for (const press of play.match(/!?./g) ?? []) {
    const letter = press.slice(-1);
    const came = press === letter ? cameOf(hall, state, letter) : null;
    const tap = tapOf(hall, came?.move.state ?? state, letter, came);
    // A box that leaves its place waits for the hand to get there.
    if (came && (forceOf(letter) || tap.on === "side"))
      out.push({
        state,
        moves,
        dir: facingOf(hall, moves),
        came: null,
        tap,
        ms: 700,
      });
    if (came) {
      state = came.move.state;
      moves += letter;
    }
    out.push({
      state,
      moves,
      dir: facingOf(hall, moves),
      came,
      tap,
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
  /** Where its first box is by now, before the `moves`. */
  box?: Partial<Box>;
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
export function pictureOf({ data, box, moves = "" }: Rule) {
  const hall = hallOf(data);
  const game = gameOf(hall);
  const boxes = game.start.boxes.map((b, n) => (n > 0 ? b : { ...b, ...box }));
  const start = { ...game.start, boxes };
  return { hall, state: stateOf({ ...game, start }, moves) };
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

/** All crates and metal, in the order in which a rule looks for one. */
const BOXES = "BOC+-";
const METAL = "+-";

/** The first of some kinds of boxes that a level has. */
const boxIn = (items: string, kinds: string): string | undefined =>
  [...kinds].find((kind) => items.includes(kind));

/**
 * A rule about the boxes of a level: its text says `{box}` for the one of the
 * kind `box`, its picture has a `B` for it, and an `M` for the level's metal.
 */
function withBox(rule: Rule, box: string, metal = box): Rule {
  const isMetal = METAL.includes(box);
  const { en, vi } = rule.text;
  return {
    ...rule,
    text: {
      en: en.replaceAll("{box}", isMetal ? "metal block" : "crate"),
      vi: vi.replaceAll("{box}", isMetal ? "khối kim loại" : "thùng"),
    },
    data: {
      ...rule.data,
      items: rule.data.items.map((row) =>
        row.replaceAll("B", box).replaceAll("M", metal),
      ),
    },
  };
}

/** What a lesson has to know of a level: all its items, and how far lifts go. */
type Has = { items: string; up: number };

const PULLED: Rule = {
  text: {
    en: "Arrows pointing in: it comes and stops beside you.",
    vi: "Mũi tên hướng vào: khối bay tới, dừng cạnh bạn.",
  },
  data: { ground: ["0000"], items: ["+..S"] },
};
const DRIVEN: Rule = {
  text: {
    en: "Arrows pointing out: it flies off until something stops it.",
    vi: "Mũi tên hướng ra: khối bay xa tới khi bị chặn.",
  },
  data: { ground: ["0000"], items: ["S-.."] },
};

/** Metal is pulled or driven away, so the magnet has a demo for each. */
function magnetLesson({ items }: Has): Lesson {
  const isPulled = items.includes("+");
  return lesson({
    name: { en: "Magnet", vi: "Nam châm" },
    ...(isPulled
      ? {
          // Two steps up: a block has to stand right here.
          data: { ground: ["0020", "0000"], items: ["..F.", "+.S."] },
          play: "!URlLU",
          text: {
            en: "Arrows in the air? Tap the block and it comes to you.",
            vi: "Thấy mũi tên trên không thì chạm khối để hút nó lại.",
          },
        }
      : {
          // The block stands lower at first: out of reach, and no arrows show.
          data: { ground: ["00002", "10000"], items: ["....F", "S.-.."] },
          play: "!rRrRRRU",
          text: {
            en: "Tap the arrows in the air and the block flies away.",
            vi: "Chạm mũi tên trên không thì khối bay ra xa.",
          },
        }),
    rules: [
      ...(isPulled ? [PULLED] : []),
      ...(items.includes("-") ? [DRIVEN] : []),
      {
        text: {
          en: "The magnet only reaches blocks that stand as high as you.",
          vi: "Nam châm chỉ với tới khối đứng ngang bậc với bạn.",
        },
        data: { ground: ["1110"], items: [isPulled ? "+.S+" : ".-S-"] },
        signs: [
          { kind: "yes", at: isPulled ? 0 : 1, z: 2 },
          { kind: "no", at: 3, z: 1 },
        ],
      },
    ],
  });
}

/** How the box of the lift's demo gets onto the plate: pushed, or flown. */
const HOLDS: Record<string, { items: string; play: string }> = {
  "+": { items: "+p.S", play: "!ULlLURR" },
  "-": { items: "p-.S", play: "!ULlLURR" },
};

/** The plate is pressed by what the level has, and its lifts go as far. */
function liftLesson({ items, up }: Has): Lesson {
  const box = boxIn(items, BOXES) ?? "B";
  const hold = HOLDS[box] ?? { items: `p${box}.S`, play: "!ULLURR" };
  const rules: Rule[] = [
    {
      text: {
        en: "Step off the plate, and its lifts go down. A {box} keeps them up.",
        vi: "Rời nút thì bệ hạ xuống. Có {box} đè lên thì bệ ở yên trên cao.",
      },
      data: { ground: ["0000"], items: ["SBpP"], up },
      box: { cell: 2 },
      moves: "R",
    },
    {
      text: {
        en: "A lift takes along all that stands on it.",
        vi: "Bệ nâng mang theo mọi thứ đang đứng trên nó.",
      },
      data: { ground: ["0000"], items: ["SpBP"], up },
      box: { cell: 3 },
      moves: "R",
    },
  ];
  return lesson({
    name: { en: "Lifts", vi: "Bệ nâng" },
    // From the left the lift is one step up, but only while it is raised.
    data: {
      ground: [`01${2 - up}3`, "0001"],
      items: ["..PF", hold.items],
      up,
    },
    play: hold.play,
    text: {
      en: "While something stands on a plate, its lifts are up.",
      vi: "Khi có vật đè lên nút, các bệ của nó nâng lên.",
    },
    rules: rules.map((rule) => withBox(rule, box)),
  });
}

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
const LESSONS: Partial<Record<Mechanic, Lesson | ((has: Has) => Lesson)>> = {
  crate: lesson({
    name: { en: "Crates", vi: "Thùng" },
    // Two steps up is too high, which makes the crate a step.
    data: { ground: ["0002", "0000"], items: ["..SF", "..B."] },
    play: "!RLDRRU",
    text: {
      en: "Push the crates and use them as steps to the flag.",
      vi: "Đẩy thùng để làm bậc mà leo tới lá cờ.",
    },
    rules: [
      {
        text: {
          en: "Pushed over a drop, it falls and fills the hole.",
          vi: "Đẩy qua chỗ thấp, thùng rơi xuống và lấp hố.",
        },
        data: { ground: ["110"], items: ["SB."] },
        signs: [{ kind: "move", from: [2.1, 1.7], to: [2.55, 0.5] }],
      },
    ],
  }),
  magnet: magnetLesson,
  bubble: lesson({
    name: { en: "Bubble", vi: "Bong bóng" },
    // Three steps up: the crate has to rise first.
    data: { ground: ["0003", "0000"], items: ["...F", ".S.O"] },
    play: "RR!U1U",
    text: {
      en: "Tap a crate: a bubble lifts it one step. Tap again: pop.",
      vi: "Chạm thùng: bong bóng nâng nó một bậc. Chạm nữa: rơi.",
    },
    rules: [
      {
        text: {
          en: "Crate beside you: tap its side for the bubble, not its top.",
          vi: "Thùng ngay cạnh: chạm mặt bên để thổi bong bóng, đừng chạm nóc.",
        },
        data: { ground: ["000"], items: ["SO."] },
      },
      {
        text: {
          en: "In its bubble a crate keeps its height, even over a pit.",
          vi: "Có bong bóng, thùng giữ nguyên độ cao, qua được hố.",
        },
        data: { ground: ["2100"], items: ["SO.."] },
        moves: "1",
        signs: [{ kind: "move", from: [2.05, 2.5], to: [2.8, 2.5] }],
      },
    ],
  }),
  rewind: lesson({
    name: { en: "Way back", vi: "Tua ngược" },
    // Two steps up: only the crate can bring the walker high enough.
    data: { ground: ["0020", "0000"], items: ["..F.", "SC.."] },
    play: "RR!UR1U",
    text: {
      en: "Tap a crate: it goes back to where it was pushed from.",
      vi: "Chạm thùng: nó quay về chỗ trước khi bị đẩy.",
    },
    rules: [
      {
        text: {
          en: "The faint copy is its old place. It goes back one push only.",
          vi: "Hình mờ là chỗ cũ của thùng. Thùng chỉ lùi được một cú đẩy.",
        },
        data: { ground: ["000"], items: ["S.C"] },
        box: { was: { cell: 1, z: 0 } },
      },
      {
        text: {
          en: "Crate beside you: tap its side to send it back, not its top.",
          vi: "Thùng ngay cạnh: chạm mặt bên để tua, đừng chạm nóc.",
        },
        data: { ground: ["000"], items: ["SC."] },
        box: { was: { cell: 2, z: 0 } },
      },
    ],
  }),
  lift: liftLesson,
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

/** The crates that are pushed, and what they are in a level. */
const PUSHED: readonly (readonly [Mechanic, string])[] = [
  ["crate", "B"],
  ["bubble", "O"],
  ["rewind", "C"],
];

/** How one pushes: told once, with the first kind of crate. */
const PUSH: Rule = {
  text: {
    en: "Arrow on top: a tap pushes the crate. No arrow: you climb it.",
    vi: "Nóc có mũi tên: chạm để đẩy thùng. Không có: chạm để leo lên.",
  },
  data: { ground: ["0000"], items: [".BSB"] },
  signs: [
    { kind: "move", from: [0.95, 0.5], to: [0.2, 0.5] },
    { kind: "go", from: [2.6, 1.2], to: [3.5, 1.1] },
  ],
};

const MAX_RULES = 3;
const MAX_TOGETHER = 3;

/**
 * What happens where two mechanics meet, the most surprising first. `boxes`: it
 * is about one of these kinds as well, see `withBox`.
 */
const TOGETHER: readonly (Rule & {
  pair: readonly Mechanic[];
  boxes?: string;
})[] = [
  {
    pair: ["rewind", "lift"],
    text: {
      en: "Push the crate past the plate and stand on the lift. Tap the crate: it goes back, and the lift takes you up.",
      vi: "Đẩy thùng qua khỏi nút rồi đứng lên bệ. Chạm vào thùng: thùng quay về nút, bệ nâng bạn lên.",
    },
    data: { ground: ["0000", "0000"], items: ["SCp.", "P..."], up: 1 },
    moves: "RRLLD",
  },
  {
    pair: ["rewind", "wheel"],
    text: {
      en: "When the turntable takes a crate along, the crate forgets its way back. You can't send it back until you push it again.",
      vi: "Thùng bị bàn xoay chở đi thì quên mất chỗ cũ. Phải đẩy nó thêm lần nữa mới tua lại được.",
    },
    data: tableWith(["...C", "....", "...S"], "-00-"),
    box: { cell: 9, z: 0 },
    isEmpty: true,
    signs: [{ kind: "no", at: 3, z: 0.5, y: 1 }],
  },
  {
    pair: ["bubble", "lift"],
    text: {
      en: "A crate in its bubble floats above the plate and does not press it. Pop the bubble, and the lifts go up.",
      vi: "Thùng trong bong bóng lơ lửng trên nút nên không đè được nút. Làm vỡ bong bóng thì bệ mới nâng lên.",
    },
    data: { ground: ["0000"], items: ["SOpP"], up: 1 },
    moves: "R1",
  },
  {
    pair: ["sink"],
    boxes: BOXES,
    text: {
      en: "When a {box} stands on a cell with dots, walk over its top: the cell does not sink.",
      vi: "Khi có {box} nằm trên ô có chấm, hãy đi qua trên nóc nó: ô đó sẽ không lún.",
    },
    // The crate hides the dots of its cell, so the next one shows some too.
    data: { ground: ["112"], items: ["SB."], soft: [".##"] },
    signs: [{ kind: "go", from: [0.6, 2.2], to: [1.5, 2.2] }],
  },
  {
    pair: ["bubble", "wind"],
    text: {
      en: "Is a crate too low to land on when you glide? Lift it with the bubble, and you can land on its top.",
      vi: "Thùng thấp quá nên bạn lượn qua mất? Cho bong bóng nâng nó lên là bạn đáp được xuống nóc thùng.",
    },
    data: { ground: ["3000"], items: ["SO.."] },
    moves: "1",
    signs: [{ kind: "go", from: [0.6, 3.4], to: [1.5, 2.2] }],
  },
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
    pair: ["magnet", "wheel"],
    text: {
      en: "The magnet does not reach across a gap of the turntable. Turn an arm into the gap first.",
      vi: "Nam châm không với qua được chỗ trống của bàn xoay. Hãy xoay một tay đỡ vào chỗ trống đó trước.",
    },
    data: tableWith(["....", ".S.M", "...."], "0---"),
    signs: [{ kind: "no", at: 2, z: 0.5, y: 1 }],
  },
  {
    pair: ["magnet"],
    boxes: "BOC",
    text: {
      en: "With a crate between you and the metal block, the magnet can't reach it. Push the crate away first.",
      vi: "Có thùng chắn giữa bạn và khối kim loại thì nam châm không với tới. Hãy đẩy thùng đi trước.",
    },
    data: { ground: ["0000"], items: ["SBM."] },
    signs: [{ kind: "no", at: 1, z: 1 }],
  },
  {
    pair: ["crate", "bubble"],
    text: {
      en: "A crate in its bubble can be pushed on top of another crate. The two make a higher step.",
      vi: "Thùng đang có bong bóng thì đẩy được lên nóc thùng khác. Hai thùng chồng lên nhau thành bậc cao hơn.",
    },
    data: { ground: ["1000"], items: ["SOB."] },
    moves: "1",
    signs: [{ kind: "move", from: [1.95, 1.5], to: [2.75, 1.5] }],
  },
  {
    pair: ["wind"],
    boxes: "BC+-",
    text: {
      en: "You can't glide off an edge that is only one step high. Climb onto a {box} there, and you can.",
      vi: "Mép chỉ cao một bậc thì không lượn được. Leo lên {box} đặt ở đó là bạn lượn được.",
    },
    data: { ground: ["1000", "1000"], items: ["B...", "S..."] },
    moves: "U",
    hasWays: true,
  },
  {
    pair: ["wheel"],
    boxes: BOXES,
    text: {
      en: "When the turntable turns, it takes along the {box} on its arm. That way you can bring it to another side.",
      vi: "Khi quay, bàn xoay chở theo {box} nằm trên tay đỡ. Nhờ vậy bạn đưa được nó sang phía khác.",
    },
    data: tableWith(["...B", "....", "...S"], "-00-"),
    box: { cell: 6, z: 0 },
    isEmpty: true,
  },
  {
    pair: ["rails"],
    boxes: BOXES,
    text: {
      en: "When a block runs along its rail, it takes along the {box} that stands on it.",
      vi: "Khi chạy trên ray, khối chở theo cả {box} nằm trên nóc nó.",
    },
    data: {
      ground: ["0000"],
      items: ["S..B"],
      rails: [{ x: 1, y: 0, z: 0, dir: "R", len: 1 }],
    },
    box: { cell: 1, z: 1 },
    signs: [{ kind: "move", from: [2.05, 1.5], to: [2.75, 1.5] }],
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
  {
    pair: ["lift"],
    boxes: "BO",
    text: {
      en: "Leave the crate right on the plate. If it slides past, the lifts go down as soon as you step off the plate.",
      vi: "Hãy để thùng nằm đúng trên nút. Lỡ đẩy quá thì bạn vừa rời nút là bệ hạ xuống.",
    },
    data: { ground: ["0000", "0000"], items: ["P...", "SBp."], up: 1 },
    moves: "RRL",
    signs: [{ kind: "move", from: [0.5, 1.3], to: [0.5, 0.3] }],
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
  const has = { items: level?.items.join("") ?? "", up: level?.up ?? 1 };
  const [pusher, crate = ""] =
    PUSHED.find(([m]) => mechanics.includes(m)) ?? [];
  const lessons = mechanics.flatMap((m): Lesson | [] => {
    const one = LESSONS[m];
    if (!one) return [];
    const own = typeof one === "function" ? one(has) : one;
    return m === pusher
      ? { ...own, rules: [withBox(PUSH, crate), ...own.rules] }
      : own;
  });
  // Where there is room for it, so that no tab gets long.
  const walked = mechanics.includes("wind")
    ? -1
    : Math.max(
        0,
        lessons.findIndex(({ rules }) => rules.length < MAX_RULES),
      );
  return {
    lessons: lessons.map((one, n) =>
      n === walked ? { ...one, rules: [...one.rules, ON_FOOT] } : one,
    ),
    together: TOGETHER.flatMap(({ pair, boxes, ...rule }) => {
      const box = boxes ? boxIn(has.items, boxes) : "B";
      return box && pair.every((m) => mechanics.includes(m))
        ? [withBox(rule, box, boxIn(has.items, METAL))]
        : [];
    }).slice(0, MAX_TOGETHER),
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
    keys: ["Shift", "←", "↑", "→", "↓"],
    text: {
      en: "Use the magnet that way",
      vi: "Dùng nam châm về hướng đó",
    },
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
