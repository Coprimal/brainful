import type { z } from "zod";
import type { Level, Ranked } from "./level.ts";
import type { Rating } from "./rating.ts";
import * as acorn from "./types/acorn.ts";
import * as answer from "./types/answer.ts";
import * as balance from "./types/balance.ts";
import * as beam from "./types/beam.ts";
import * as blocks from "./types/blocks.ts";
import * as bounce from "./types/bounce.ts";
import * as bubble from "./types/bubble.ts";
import * as cards from "./types/cards.ts";
import * as chess from "./types/chess.ts";
import * as climb from "./types/climb.ts";
import * as combo from "./types/combo.ts";
import type { VerifyResult } from "./types/common.ts";
import * as cubes from "./types/cubes.ts";
import * as echo from "./types/echo.ts";
import * as eras from "./types/eras.ts";
import * as faces from "./types/faces.ts";
import * as fence from "./types/fence.ts";
import * as flags from "./types/flags.ts";
import * as fleet from "./types/fleet.ts";
import * as gates from "./types/gates.ts";
import * as gears from "./types/gears.ts";
import * as gems from "./types/gems.ts";
import * as hanoi from "./types/hanoi.ts";
import * as ink from "./types/ink.ts";
import * as jump from "./types/jump.ts";
import * as knight from "./types/knight.ts";
import * as labyrinth from "./types/labyrinth.ts";
import * as latin from "./types/latin.ts";
import * as lift from "./types/lift.ts";
import * as lights from "./types/lights.ts";
import * as link from "./types/link.ts";
import * as magnet from "./types/magnet.ts";
import * as matrix from "./types/matrix.ts";
import * as maze from "./types/maze.ts";
import * as mines from "./types/mines.ts";
import * as mirror from "./types/mirror.ts";
import * as nonogram from "./types/nonogram.ts";
import * as patch from "./types/patch.ts";
import * as pegs from "./types/pegs.ts";
import * as pin from "./types/pin.ts";
import * as pipes from "./types/pipes.ts";
import * as push from "./types/push.ts";
import * as pyramid from "./types/pyramid.ts";
import * as rails from "./types/rails.ts";
import * as recall from "./types/recall.ts";
import * as rewind from "./types/rewind.ts";
import * as river from "./types/river.ts";
import * as robot from "./types/robot.ts";
import * as roll from "./types/roll.ts";
import * as scales from "./types/scales.ts";
import * as sequence from "./types/sequence.ts";
import * as shadow from "./types/shadow.ts";
import * as shift from "./types/shift.ts";
import * as sight from "./types/sight.ts";
import * as sink from "./types/sink.ts";
import * as slice from "./types/slice.ts";
import * as slide from "./types/slide.ts";
import * as stroke from "./types/stroke.ts";
import * as sudoku6 from "./types/sudoku6.ts";
import * as sums from "./types/sums.ts";
import * as swap from "./types/swap.ts";
import * as tetra from "./types/tetra.ts";
import * as trail from "./types/trail.ts";
import * as twins from "./types/twins.ts";
import * as twist from "./types/twist.ts";
import * as water from "./types/water.ts";
import * as wheel from "./types/wheel.ts";
import * as wind from "./types/wind.ts";
import type { Exam } from "./vary.ts";

export type LevelType = {
  schema: z.ZodType;
  verify(level: Level, submission: unknown): VerifyResult;
  allowsTimeLimit: boolean;
  /** Levels of these difficulties need a time limit, the others have none. */
  timed?: readonly Ranked[];
  /**
   * Its levels may be super hard: such a level has no time limit, is in no test
   * and no daily pick, and is offered only to a player who turned it on.
   */
  superhard?: true;
  /** The shortest `timeLimit` a level with this data may have. */
  minSeconds?(data: unknown): number;
  /** A submission `verify` accepts, for admin mode; null when none is found. */
  solution(data: unknown): unknown;
  unique?(data: unknown): "unique" | "none" | "multiple" | "unknown";
  /** Solvable one plain step at a time, never by trying: every easy level is. */
  direct?(data: unknown): boolean;
  /**
   * On a 3D board: `home` when every cell shows in the first view, `lost` when
   * a piece doesn't, `never` when a cell the player needs is hidden in all
   * four, else `turned`.
   */
  seen?(data: unknown): "home" | "turned" | "lost" | "never";
  /** It can be solved without what its type is about, or that is not certain. */
  idle?(data: unknown): boolean;
  /** What makes a valid level unfair or unclear, in one sentence; null if nothing. */
  flaw?(data: unknown): string | null;
  /** The server accepts drafts of this type, made in the level editor. */
  creatable?: true;
  /** Its name for link previews, as in the client's registry; with `creatable`. */
  englishName?: string;
  /** An estimate of how hard the board is; "unrated" when the budget is spent. */
  rate?(data: unknown): Rating | "unrated";
  /** A solution that differs from `known`; "unknown" when the budget is spent. */
  another?(
    data: unknown,
    known: unknown,
  ): "unique" | "unknown" | { submission: unknown };
  /** Its variants and time limits in the test; a type without it stays out. */
  exam?: Exam;
};

/** A new mechanic is one line here (plus its view in src/client). */
export const registry = {
  trail,
  sudoku6,
  balance,
  gems,
  blocks,
  lights,
  nonogram,
  maze,
  push,
  latin,
  pipes,
  fence,
  stroke,
  slide,
  patch,
  scales,
  river,
  answer,
  robot,
  mirror,
  sums,
  link,
  knight,
  pyramid,
  cards,
  roll,
  sight,
  fleet,
  pegs,
  swap,
  shift,
  twist,
  jump,
  flags,
  recall,
  hanoi,
  mines,
  matrix,
  sequence,
  labyrinth,
  climb,
  shadow,
  cubes,
  slice,
  beam,
  water,
  wheel,
  chess,
  rails,
  twins,
  sink,
  magnet,
  bubble,
  acorn,
  bounce,
  wind,
  rewind,
  lift,
  faces,
  tetra,
  combo,
  eras,
  echo,
  pin,
  ink,
  gears,
  gates,
} satisfies Record<string, LevelType>;

export type TypeName = keyof typeof registry;

/** Own keys only, so a level `type` like "toString" is unknown, not a crash. */
export function levelType(type: string): LevelType | undefined {
  return Object.hasOwn(registry, type) ? registry[type as TypeName] : undefined;
}
