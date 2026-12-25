import { useMemo, useRef } from "preact/hooks";
import {
  type Cliff,
  gameOf,
  glideOf,
  heightOf,
  isFan,
  nowOf,
  parseCliff,
  type State,
} from "../../../core/types/wind-sim.ts";
import { viaMs } from "../../board/isoTurn.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import type { Dir } from "../../board/steps.ts";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { facingOf, letterOn, stopsOf, viaOf } from "./logic.ts";
import { cellOf, itemsOf, topOf, under, Ways } from "./Shapes.tsx";

addMessages({
  en: {
    "wind.board":
      "Glide board. Arrow keys or W, A, S, D walk one step, or glide off a high edge and from a fan; Backspace takes it back.",
    "wind.walk": "Walked. {at}",
    "wind.glide": "Glided, cells: {n}. {at}",
    "wind.gem": "Took a gem, {n} left. {at}",
    "wind.at": "Row {row}, column {col}, height {z}.",
    "wind.fan": "Over a fan.",
    "wind.swap": "The other fans blow now.",
  },
  vi: {
    "wind.board":
      "Bàn Lượn gió. Phím mũi tên hoặc W, A, S, D để đi từng bước, hoặc lượn từ mép cao và từ quạt; Backspace để lùi lại.",
    "wind.walk": "Đã đi. {at}",
    "wind.glide": "Đã lượn {n} ô. {at}",
    "wind.gem": "Đã lấy ngọc, còn {n}. {at}",
    "wind.at": "Hàng {row}, cột {col}, độ cao {z}.",
    "wind.fan": "Đang ở trên quạt.",
    "wind.swap": "Các quạt kia giờ mới thổi.",
  },
});

export default function WindView(props: ViewProps) {
  const cliff = useMemo(() => parseCliff(props.level.data), [props.level.data]);
  return cliff ? <WindBoard play={props} cliff={cliff} /> : null;
}

function WindBoard({ play, cliff }: { play: ViewProps; cliff: Cliff }) {
  const t = useT();
  const game = useMemo(() => gameOf(cliff), [cliff]);

  // Only a move forward is flown: Undo and Reset just set the walker back.
  // `null`: the first picture, of a play that is over already.
  const last = useRef<{ moves: string | null; isOn: boolean; since: number }>({
    moves: null,
    isOn: false,
    since: 0,
  });
  const cameBy = ({ state, moves, before }: Look<State>) => {
    const old = last.current.moves;
    if (moves !== old)
      last.current = {
        moves,
        isOn: old !== null && moves.startsWith(old),
        since: old === null ? 0 : performance.now(),
      };
    if (!before || !last.current.isOn) return null;
    return {
      cliff: nowOf(cliff, before),
      from: before.at,
      dir: facingOf(moves),
      gem: state.left.length < before.left.length,
    };
  };

  const say = ({ state, moves, before }: Look<State>) => {
    const { at, left } = state;
    const now = nowOf(cliff, state);
    const place = [
      t("wind.at", {
        row: String(Math.floor(at / cliff.w) + 1),
        col: String((at % cliff.w) + 1),
        z: String(heightOf(now, at)),
      }),
      ...(isFan(now, at) ? [t("wind.fan")] : []),
      ...(before && !before.isSwapped !== !state.isSwapped
        ? [t("wind.swap")]
        : []),
    ].join(" ");
    if (before && left.length < before.left.length)
      return t("wind.gem", { n: String(left.length), at: place });
    const way =
      before && glideOf(nowOf(cliff, before), before.at, facingOf(moves));
    if (!way) return t("wind.walk", { at: place });
    const cells = new Set(way.map((s) => s.cell)).size;
    return t("wind.glide", { n: String(cells), at: place });
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={cliff.w}
      h={cliff.h}
      top={topOf(cliff)}
      name={t("wind.board")}
      say={say}
      under={under}
      cellOf={(_, id) => cellOf(id)}
      letterOfTap={(state, id) =>
        letterOn(nowOf(cliff, state), state.at, cellOf(id))
      }
      items={(look) => {
        const { state, moves, bump } = look;
        const dir = (bump?.letter as Dir | undefined) ?? facingOf(moves);
        const came = cameBy(look);
        return itemsOf(cliff, state, {
          dir,
          bump: bump && { dir, n: bump.n },
          came,
          since: last.current.since,
        });
      }}
      ways={(view, look) => {
        if (game.isWon(look.state)) return null;
        const came = cameBy(look);
        const stops = came && stopsOf(came.cliff, came.from, came.dir);
        // The ways may be switched on again in the middle of a flight, or later.
        const flown = performance.now() - last.current.since;
        return (
          <Ways
            key={look.moves}
            cliff={nowOf(cliff, look.state)}
            at={look.state.at}
            view={view}
            wait={stops ? Math.max(0, viaMs(viaOf(stops)) - flown) : 0}
          />
        );
      }}
    />
  );
}
