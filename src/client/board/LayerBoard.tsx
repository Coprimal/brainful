import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { type Point, UNIT, type View, viewSize } from "../../core/iso.ts";
import { sidesDone } from "../../core/layers.ts";
import { addMessages, useT } from "../i18n";
import type { ViewProps } from "../types/registry";
import { type Grab, IsoBoard } from "./IsoBoard";
import { BentArrow, LayerSolid, type Skin, TurnArrows } from "./LayerSolid";
import type { Puzzle } from "./layerPlay.ts";
import {
  arrowAt,
  arrowsOf,
  behind,
  besideAt,
  degreesOf,
  foldOf,
  type Look,
  middleOf as lowOf,
  nearestSeen,
  type Pull,
  pullOf,
  pullsOf,
  type Shape,
  seenOf,
  snapOf,
  stickerAt,
} from "./layerShape.ts";
import type { Turn } from "./turns.ts";
import { useLayers } from "./useLayers.ts";

// The board of a solid whose layers turn. A drag on a sticker turns its layer,
// a drag beside the solid turns the view. A click marks a sticker and shows an
// arrow for each way its layers go; the arrow keys move that mark, and turn
// with Shift.

addMessages({
  en: {
    "layers.turned": "{turn}. {done} of {of} sides done.",
    "layers.undone": "Undone. {done} of {of} sides done.",
  },
  vi: {
    "layers.turned": "{turn}. Xong {done} trên {of} mặt.",
    "layers.undone": "Đã hoàn tác. Xong {done} trên {of} mặt.",
  },
});

/** How far in the middle of the second picture is, as a share of how far the
 * solid reaches. */
const BACK_AT = 0.82;

const WAYS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

const NOTHING: never[] = [];

/** Where on the board the solid's own (0, 0) is: its picture in the middle. */
const middleOf = (shape: Shape, view: View) => {
  const { y, height } = viewSize(view, 0);
  return y + height / 2 - lowOf(shape, view);
};

export function LayerBoard(props: {
  play: ViewProps;
  puzzle: Puzzle;
  shape: Shape;
  skin: Skin;
  /** The room of the board, in cells. */
  room: Pick<View, "w" | "h" | "top">;
  name: string;
  /** For screen readers: a turn, and a sticker with its color. */
  turnText: (turn: Turn) => string;
  stickerText: (sticker: number, color: string) => string;
}): JSX.Element {
  const { play, puzzle, shape, skin, room } = props;
  const reach = Math.max(
    ...shape.sides.flatMap(({ points }) => points.map((p) => Math.hypot(...p))),
  );
  const inset = BACK_AT * reach * UNIT * shape.back;
  const t = useT();
  const [marked, setMarked] = useState<number | null>(null);
  /** What was said last is about the mark, not about a turn. */
  const [isMark, setIsMark] = useState(false);
  /** The keys are in use: more than two ways have a number each. */
  const [isKeyed, setIsKeyed] = useState(false);
  /** The layer a finger holds. */
  const drag = useRef<{ pull: Pull; degrees: number } | null>(null);
  /** The view as it was drawn last. */
  const look = useRef<Look>({ angle: 30 });

  /** Something moved it: a drag is over, and there is more to say than the mark. */
  const drop = () => {
    drag.current = null;
    setIsMark(false);
  };
  const game = useLayers(puzzle, shape.step, play, drop);
  const { s, spin, hinted, last, isDone } = game;
  /** An arrow key can't say which of three lines: each has a number instead. */
  const hasNumbers = shape.pulls.some((p) => p.length > 2);

  const mark = (sticker: number | null) => {
    setMarked(sticker);
    setIsMark(sticker !== null);
  };
  /** Once the board has turned, the mark goes to a sticker in sight. */
  const markIn = (view: Look) =>
    marked === null || seenOf(shape, view, marked)
      ? marked
      : nearestSeen(shape, view, marked);

  const turn = (next: Turn, from?: number) => {
    if (!game.ended()) game.go(next, from);
  };

  const onGrab = (p: Point, view: View): Grab | null => {
    if (game.ended()) return null;
    setIsKeyed(false);
    const at = { x: p.x, y: p.y - middleOf(shape, view) };
    const known = markIn(view);
    const arrow =
      known === null ? null : arrowAt(arrowsOf(shape, known), view, at);
    const sticker = arrow ? known : stickerAt(shape, view, at);
    if (sticker === null) return null;
    const pulls = pullsOf(shape, view, sticker);
    let mine: typeof drag.current = null;
    return {
      onMove: (by) => {
        if (game.ended()) return;
        if (!mine) {
          if (Math.hypot(by.x, by.y) < (shape.sure ?? 0)) return;
          const pull = pullOf(pulls, by);
          if (!pull) return;
          mine = { pull, degrees: 0 };
          drag.current = mine;
          // Whoever drags needs no arrows.
          if (!arrow) setMarked(null);
        }
        // Something else moved the solid meanwhile: the drag is over.
        if (drag.current !== mine) return;
        mine.degrees = degreesOf(shape, sticker, mine.pull, by);
        game.hold({ grip: mine.pull.grip, by: mine.degrees });
      },
      onDrop: () => {
        if (!mine || drag.current !== mine) return;
        drop();
        const { degrees, pull } = mine;
        const turns = snapOf(shape, degrees);
        const by = foldOf(shape, turns);
        const from = degrees - turns * shape.step;
        if (by) turn({ on: pull.grip, by }, from);
        else game.letGo({ grip: pull.grip, by: from });
      },
      onCancel: () => {
        if (!mine || drag.current !== mine) return;
        drop();
        game.rest();
      },
      onTap: () => {
        if (arrow) turn({ on: arrow.grip, by: arrow.by });
        else mark(sticker === known ? null : sticker);
      },
    };
  };

  const onKey = (e: KeyboardEvent) => {
    const way = WAYS[e.key];
    // By its place: with Shift the key gives another sign. Not the number pad,
    // whose keys may be arrows.
    const number = /^Digit([1-9])$/.exec(e.code)?.[1];
    const isPlain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (hasNumbers && number && isPlain) {
      e.preventDefault();
      setIsKeyed(true);
      const from = nearestSeen(shape, look.current, marked);
      const grip = shape.pulls[from]?.[Number(number) - 1];
      if (marked === null) mark(from);
      else if (grip && !e.repeat) {
        setMarked(from);
        turn({ on: grip, by: e.shiftKey ? -1 : 1 });
      }
    } else if (way) {
      setIsKeyed(true);
      e.preventDefault();
      const from = nearestSeen(shape, look.current, marked);
      const pulls = pullsOf(shape, look.current, from);
      const pull = pullOf(pulls, way);
      if (marked === null) mark(from);
      else if (!e.shiftKey || hasNumbers)
        mark(besideAt(shape, look.current, from, way) ?? from);
      else if (pull && !e.repeat) {
        const by = pull.on.x * way.x + pull.on.y * way.y > 0 ? 1 : -1;
        setMarked(from);
        turn({ on: pull.grip, by });
      }
    } else if (e.key === "Backspace") {
      e.preventDefault();
      game.undo();
    } else if (e.key === "Escape") mark(null);
  };

  const said = () => {
    if (isMark && marked !== null)
      return props.stickerText(marked, s[marked] ?? "");
    const sides = sidesDone(puzzle.solid, s);
    const count = { done: String(sides.done), of: String(sides.of) };
    if (game.isUndone) return t("layers.undone", count);
    return last
      ? t("layers.turned", { turn: props.turnText(last), ...count })
      : "";
  };

  return (
    <IsoBoard
      {...room}
      items={NOTHING}
      name={props.name}
      tilts={shape.tilts}
      viewStep={shape.viewStep}
      resetKey={play.resetKey}
      say={said()}
      review={play.mode === "review"}
      onGrab={onGrab}
      onKey={onKey}
      over={(view) => {
        look.current = view;
        const at = markIn(view);
        const all = { shape, skin, s, spin };
        const { x, y } = viewSize(view, 0);
        return (
          <>
            <g
              class="layers-back"
              transform={`translate(${(x + inset).toFixed(1)} ${(y + inset).toFixed(1)}) scale(${shape.back})`}
            >
              <g
                transform={`translate(0 ${(-lowOf(shape, behind(view))).toFixed(1)})`}
              >
                <LayerSolid {...all} look={behind(view)} />
              </g>
            </g>
            <g transform={`translate(0 ${middleOf(shape, view).toFixed(1)})`}>
              <LayerSolid
                {...all}
                look={view}
                marked={isDone ? null : at}
                hinted={hinted?.on ?? null}
              />
              {hinted && (
                <BentArrow
                  shape={shape}
                  grip={hinted.on}
                  by={hinted.by}
                  look={view}
                />
              )}
              {at !== null && !isDone && !spin && (
                <TurnArrows
                  arrows={arrowsOf(shape, at)}
                  look={view}
                  hasNumbers={hasNumbers && isKeyed}
                />
              )}
            </g>
          </>
        );
      }}
    />
  );
}
