import {
  cellsAt,
  isWon,
  type Place,
  type Play,
  parsePlace,
} from "../../../core/types/echo-sim.ts";
import { type Dir, target } from "../../board/steps.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { playOf } from "./logic.ts";

// The pure part of the Past Self guide: a made-up board (not a level) and the
// play of the hand on it, then the rules, each with a row of cells. Every
// position is a play that the core replays. No DOM.

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Back to the start of time: your past self holds the door.",
  vi: "Về lúc đầu để mình của lúc trước giữ cửa mở.",
};

/** A button under the board, by the letter it adds to the play. */
export type Key = "W" | "B";
/** In the words of the board. */
export const BUTTONS: Record<Key, DemoText> = {
  W: { en: "Wait", vi: "Đợi" },
  B: { en: "Back to the start of time", vi: "Về lúc đầu" },
};

export const DEMO = { rows: ["aSAF"], selves: 2 };
export const BOARD = parsePlace(DEMO) as Place;

/** What the hand presses, a cell or a button; `isStuck`: it does nothing. */
type Press = { letter: string; tap: number | Key; ms: number; stuck?: Dir };

const PRESSES: readonly Press[] = [
  // Nobody is on the plate.
  { letter: "", tap: 2, ms: 1600, stuck: "R" },
  { letter: "L", tap: 0, ms: 1200 },
  { letter: "B", tap: "B", ms: 1500 },
  { letter: "W", tap: "W", ms: 1700 },
  { letter: "R", tap: 2, ms: 900 },
  { letter: "R", tap: 3, ms: 2400 },
];

/** `isDown`: the hand presses; `stuck`: what the player can't do. */
export type Shot = Pick<Press, "tap" | "ms" | "stuck"> & {
  moves: string;
  play: Play;
  /** The step refused last, as it was then: self `self` into the door `cell`.
   * Kept as it is, so nothing leans, shakes or is drawn anew after it. */
  refused?: { dir: Dir; self: number; cell: number };
  isDown?: boolean;
  solved?: boolean;
};

/** The hand is long on its way, so things wait for it (ms). */
const AIM_MS = 440;
const DOWN_MS = 120;

function shotsOf(presses: readonly Press[]): Shot[] {
  let last = { moves: "", play: playOf(BOARD, "") } as Pick<
    Shot,
    "moves" | "play" | "refused"
  >;
  const out: Shot[] = [{ ...last, tap: presses[0]?.tap ?? 0, ms: 900 }];
  for (const { letter, tap, ms, stuck } of presses) {
    out.push({ ...last, tap, ms: AIM_MS });
    out.push({ ...last, tap, isDown: true, ms: DOWN_MS });
    const moves = last.moves + letter;
    const play = playOf(BOARD, moves);
    const at = cellsAt(play).at(-1) as number;
    const refused = stuck && {
      dir: stuck,
      self: play.past.length,
      cell: target(BOARD.w, BOARD.h, at, stuck),
    };
    last = { moves, play, refused: refused ?? last.refused };
    out.push({ ...last, tap, stuck, solved: isWon(BOARD, play), ms });
  }
  return out;
}

export const SHOTS: readonly Shot[] = shotsOf(PRESSES);

/** A board of one row, the play that leads to what is drawn, and its columns. */
export type Picture = {
  row: string;
  moves: string;
  from: number;
  cols: number;
  /** The way the player can't go. */
  refused?: Dir;
  /** Where a self that is not there yet will stand. */
  later?: number;
};

export function pictureOf({ row, moves }: Picture): {
  place: Place;
  play: Play;
} {
  const place = parsePlace({ rows: [row], selves: 2 }) as Place;
  return { place, play: playOf(place, moves) };
}

/** `of`: only for a level with several plates. */
export type Rule = {
  text: DemoText;
  /** What was, then what is; or only one of them. */
  pictures: readonly Picture[];
  /** Drawn as the strip of self 1 under the board. */
  isStrip?: boolean;
  of?: "plates";
};

const RULES: readonly Rule[] = [
  {
    text: {
      en: "A shut door lets nobody through.",
      vi: "Cửa đang đóng thì không ai qua được.",
    },
    pictures: [{ row: "aSAF", moves: "", from: 0, cols: 3, refused: "R" }],
  },
  {
    text: {
      en: "Door A is open while somebody stands on plate a (same letter).",
      vi: "Có người trên nút a thì cửa A mở (cùng chữ cái).",
    },
    pictures: [{ row: "aSAF", moves: "L", from: 0, cols: 3 }],
  },
  {
    text: {
      en: "Back at the start, self 1 repeats your steps, then stops.",
      vi: "Về lúc đầu: mình số 1 đi lại như cũ rồi dừng.",
    },
    pictures: [
      { row: "aSAF", moves: "L", from: 0, cols: 2 },
      { row: "aSAF", moves: "LBW", from: 0, cols: 2 },
    ],
  },
  {
    text: {
      en: "If self 1 is not on the plate yet, press Wait.",
      vi: "Nếu mình số 1 chưa tới nút thì nhấn Đợi.",
    },
    pictures: [{ row: "a.SAF", moves: "LLBW", from: 0, cols: 4 }],
    of: "plates",
  },
  {
    text: {
      en: "The strip under the board shows when self 1 holds a plate.",
      vi: "Dải dưới bàn cho biết lúc mình số 1 đứng trên nút.",
    },
    pictures: [{ row: "a.SAF", moves: "LLBW", from: 0, cols: 4 }],
    isStrip: true,
  },
];

/** The rules for what a level has; without a level, all of them. */
export function rulesOf(data: unknown): Rule[] {
  const cells = parsePlace(data)?.cells;
  const plates = cells?.filter((c) => /[a-c]/.test(c)).length ?? 2;
  return RULES.filter(({ of }) => !of || plates > 1);
}

/** The link to the finer points. */
export const MORE: DemoText = {
  en: "More about doors and selves",
  vi: "Thêm vài điều nên biết",
};

export const LIMITS: readonly { text: DemoText; picture: Picture }[] = [
  {
    text: {
      en: "You and your past selves walk through each other.",
      vi: "Bạn và mình của lúc trước đi xuyên qua nhau được.",
    },
    picture: { row: "S..aAF", moves: "RRBR", from: 0, cols: 3 },
  },
  {
    text: {
      en: "A door stays open while somebody stands in it.",
      vi: "Còn người đứng trong cửa thì cửa vẫn mở.",
    },
    picture: { row: "SaAF", moves: "RR", from: 0, cols: 3 },
  },
  {
    text: {
      en: "Self 2 can't help self 1: it is not there yet.",
      vi: "Mình số 2 đến sau nên không giúp được mình số 1.",
    },
    picture: {
      row: "aSAF",
      moves: "",
      from: 0,
      cols: 3,
      refused: "R",
      later: 0,
    },
  },
];

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk one step", vi: "Đi một bước" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "Walk too", vi: "Cũng để đi" },
  },
  { keys: ["Space"], text: BUTTONS.W },
  { keys: ["B"], text: BUTTONS.B },
  {
    keys: ["Backspace"],
    text: { en: "Take the last move back", vi: "Lùi lại một bước" },
  },
];
