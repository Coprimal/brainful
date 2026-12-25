import { useMemo, useRef } from "preact/hooks";
import {
  type Dir,
  gameOf,
  parseStage,
  type Stage,
  type State,
  taken,
} from "../../../core/types/twins-sim.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { heldBack, letterOn } from "./logic.ts";
import { cellOf, itemsOf, type Lean, topOf, under } from "./Shapes.tsx";

addMessages({
  en: {
    "twins.board":
      "Twins board. Arrow keys or W, A, S, D move everyone one step the same way; Backspace takes it back.",
    "twins.at": "Row {row}, column {col}, height {z}.",
    "twins.flags": "Flags taken: {n} of {all}.",
  },
  vi: {
    "twins.board":
      "Bàn Song sinh. Phím mũi tên hoặc W, A, S, D để cả nhóm cùng đi một bước; Backspace để lùi lại.",
    "twins.at": "Hàng {row}, cột {col}, độ cao {z}.",
    "twins.flags": "Đã tới {n} trên {all} lá cờ.",
  },
});

export default function TwinsView(props: ViewProps) {
  const stage = useMemo(() => parseStage(props.level.data), [props.level.data]);
  return stage ? <TwinsBoard play={props} stage={stage} /> : null;
}

function TwinsBoard({ play, stage }: { play: ViewProps; stage: Stage }) {
  const t = useT();
  const game = useMemo(() => gameOf(stage), [stage]);

  /** The moves drawn last, and whether they went on: only then do those held
   * back lean, not when a step is taken back or a game is opened again. */
  const last = useRef<{ moves?: string; isOn: boolean }>({ isOn: false });

  const leanOf = ({ moves, before, bump }: Look<State>): Lean | null => {
    const { current } = last;
    if (current.moves !== moves)
      last.current = {
        moves,
        isOn: moves.length > (current.moves ?? moves).length,
      };
    // Refused: nobody can go. Under 0, so that it never looks like a move.
    if (bump) return { who: stage.starts.map(() => true), n: -bump.n };
    return last.current.isOn
      ? { who: heldBack(stage, before, moves), n: moves.length }
      : null;
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={stage.w}
      h={stage.h}
      top={topOf(stage)}
      name={t("twins.board")}
      say={({ state }) =>
        [
          ...state.walkers.map(({ cell, z }) =>
            t("twins.at", {
              row: String(Math.floor(cell / stage.w) + 1),
              col: String((cell % stage.w) + 1),
              z: String(z),
            }),
          ),
          t("twins.flags", {
            n: String(taken(stage, state).length),
            all: String(stage.flags.length),
          }),
        ].join(" ")
      }
      under={under}
      cellOf={(_, id) => cellOf(id)}
      letterOfTap={(state, id, last) =>
        letterOn(stage, state, cellOf(id), last)
      }
      hasArrows
      items={(look) => {
        const { state, moves, bump } = look;
        const dir = (bump?.letter ?? (moves.slice(-1) || "D")) as Dir;
        return itemsOf(stage, state, dir, leanOf(look));
      }}
    />
  );
}
