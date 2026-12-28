import type { ComponentType } from "preact";
import type { Level, LocaleText } from "../../core/level.ts";
import type { VerifyResult } from "../../core/types/common.ts";
import type { MedalShape } from "../badges/Medal";
import type { EditorModule } from "../create/editor";
import type { KeyRow } from "../help/script";
import { needWords, type Translate, useLanguage, useT } from "../i18n";
import type { IconName } from "../ui/Icon";
import { acorn } from "./acorn/entry.ts";
import { answer } from "./answer/entry.ts";
import { balance } from "./balance/entry.ts";
import { beam } from "./beam/entry.ts";
import { blocks } from "./blocks/entry.ts";
import { bounce } from "./bounce/entry.ts";
import { bubble } from "./bubble/entry.ts";
import { cards } from "./cards/entry.ts";
import { chess } from "./chess/entry.ts";
import { climb } from "./climb/entry.ts";
import { combo } from "./combo/entry.ts";
import { cubes } from "./cubes/entry.ts";
import { echo } from "./echo/entry.ts";
import { eras } from "./eras/entry.ts";
import { faces } from "./faces/entry.ts";
import { fence } from "./fence/entry.ts";
import { flags } from "./flags/entry.ts";
import { fleet } from "./fleet/entry.ts";
import { gates } from "./gates/entry.ts";
import { gears } from "./gears/entry.ts";
import { gems } from "./gems/entry.ts";
import { hanoi } from "./hanoi/entry.ts";
import { ink } from "./ink/entry.ts";
import { jump } from "./jump/entry.ts";
import { knight } from "./knight/entry.ts";
import { labyrinth } from "./labyrinth/entry.ts";
import { latin } from "./latin/entry.ts";
import { lift } from "./lift/entry.ts";
import { lights } from "./lights/entry.ts";
import { link } from "./link/entry.ts";
import { magnet } from "./magnet/entry.ts";
import { matrix } from "./matrix/entry.ts";
import { maze } from "./maze/entry.ts";
import { mines } from "./mines/entry.ts";
import { mirror } from "./mirror/entry.ts";
import { nonogram } from "./nonogram/entry.ts";
import { patch } from "./patch/entry.ts";
import { pegs } from "./pegs/entry.ts";
import { pin } from "./pin/entry.ts";
import { pipes } from "./pipes/entry.ts";
import { push } from "./push/entry.ts";
import { pyramid } from "./pyramid/entry.ts";
import { rails } from "./rails/entry.ts";
import { recall } from "./recall/entry.ts";
import { rewind } from "./rewind/entry.ts";
import { river } from "./river/entry.ts";
import { robot } from "./robot/entry.ts";
import { roll } from "./roll/entry.ts";
import { scales } from "./scales/entry.ts";
import { sequence } from "./sequence/entry.ts";
import { shadow } from "./shadow/entry.ts";
import { shift } from "./shift/entry.ts";
import { sight } from "./sight/entry.ts";
import { sink } from "./sink/entry.ts";
import { slice } from "./slice/entry.ts";
import { slide } from "./slide/entry.ts";
import { stroke } from "./stroke/entry.ts";
import { sudoku6 } from "./sudoku6/entry.ts";
import { sums } from "./sums/entry.ts";
import { swap } from "./swap/entry.ts";
import { tetra } from "./tetra/entry.ts";
import { trail } from "./trail/entry.ts";
import { twins } from "./twins/entry.ts";
import { twist } from "./twist/entry.ts";
import { water } from "./water/entry.ts";
import { wheel } from "./wheel/entry.ts";
import { wind } from "./wind/entry.ts";

// Client side of the puzzle types: one folder per type (`<type>/`), its view
// and guide loaded lazily so the entry bundle never carries them.

/** What the shell gives every view. Views never verify on their own. */
export type ViewProps = {
  level: Level;
  mode: "play" | "review";
  /** The solved submission (review mode); each type narrows `unknown`. */
  submission: unknown;
  /**
   * Review of a solution nobody played (admin mode): a view whose solved board
   * alone does not tell how to get there shows the steps too.
   */
  revealed: boolean;
  /** On `ok: false` the view keeps its state and plays `shake` on the board. */
  onSubmit(submission: unknown): VerifyResult;
  /** Changes: the view clears its state. Only "Play again" and Reset bump it. */
  resetKey: number;
  /** Bumped once per Undo press: the view undoes one step. */
  undoKey: number;
  /** Tells the shell whether Undo is possible (enables the button). */
  onCanUndo(can: boolean): void;
  /**
   * Bumped once per Hint press when the type has `boardHint`: the view shows
   * one hint on the board itself (for trail: draws the next correct cell).
   */
  hintKey: number;
  /**
   * Tells the shell that the next hint would show nothing new (no way on, or a
   * step shown before), so it is free. Only for a view whose hint may leave
   * the board as it is.
   */
  onHintIdle(idle: boolean): void;
  /**
   * Tells the shell that the board began again by itself, as with Reset: the
   * hints paid for are free on it. Only for a view with its own Play again.
   */
  onRestart(): void;
  /**
   * The player cannot watch the board now: the clock has not started, a
   * dialog of the shell is open, or the time is up. Only for a view that
   * shows something by itself.
   */
  paused: boolean;
};

export type GuideProps = {
  /** For the texts of the guide, `{ en, vi }` each. */
  t: Translate;
  /** The data of the level it is opened on, for a guide that shows only what
   * the level has; none on the pages of a whole type. */
  data?: unknown;
};

/** The art tile's size in px (square); small sizes drop fine detail. */
export type ArtProps = { size?: number };

export type ViewModule = { default: ComponentType<ViewProps> };
/** `keys`: the type's keyboard help rows, shown on computers only (empty for
 * a type with no keyboard play); a function where they depend on the level. */
export type GuideModule = {
  default: ComponentType<GuideProps>;
  keys: readonly KeyRow[] | ((data: unknown) => readonly KeyRow[]);
};

export type ClientType = {
  name: LocaleText;
  /** A CSS color, normally a token such as "var(--accent-trail)". */
  accent: string;
  /** An icon name for the type cards (drawn by <Icon />, never as markup). */
  icon: IconName;
  view(): Promise<ViewModule>;
  guide(): Promise<GuideModule>;
  /** Players can make levels of it; needs `creatable` and `rate` in core. */
  editor?(): Promise<EditorModule>;
  /** The guide needs more than a caption (opens as a full page). */
  complexGuide?: boolean;
  /** The board is drawn in 3D and height is in the rules; shown as "3D". */
  is3d?: boolean;
  /** Hint shows on the board (the view handles `hintKey`), not as text. */
  boardHint?: boolean;
  /**
   * The type's signature tile for Home and the styleguide: a tiny inline SVG,
   * eager (never a level's board, so it spoils nothing). Decorative.
   */
  art: ComponentType<ArtProps>;
  /** The shape of the type's badges, drawn by <Medal />. */
  medal: MedalShape;
};

const types = {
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
} satisfies Record<string, ClientType>;

/** Loads a part of a type together with the type's words (i18n.ts). */
const withWords =
  <Part>(type: string, load: () => Promise<Part>) =>
  async (): Promise<Part> => {
    const [part] = await Promise.all([load(), needWords(type)]);
    return part;
  };

export const clientTypes = Object.fromEntries(
  Object.entries<ClientType>(types).map(([id, type]) => [
    id,
    {
      ...type,
      view: withWords(id, type.view),
      guide: withWords(id, type.guide),
      editor: type.editor && withWords(id, type.editor),
    },
  ]),
) as Record<keyof typeof types, ClientType>;

/** Every type with its id, by name in the alphabet of the player's language. */
export function useTypesByName(): [string, ClientType][] {
  const t = useT();
  const { compare } = new Intl.Collator(useLanguage());
  return Object.entries<ClientType>(clientTypes).sort(([, a], [, b]) =>
    compare(t(a.name), t(b.name)),
  );
}

/** Own keys only, so a level `type` like "toString" is unknown, not a crash. */
export function clientType(type: string): ClientType | undefined {
  return Object.hasOwn(clientTypes, type)
    ? (clientTypes as Record<string, ClientType>)[type]
    : undefined;
}
