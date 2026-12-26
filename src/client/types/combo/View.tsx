import { useMemo, useRef } from "preact/hooks";
import {
  type ComboData,
  gameOf,
  type Hall,
  hallOf,
  heightOf,
  levelProblem,
  type Mechanic,
  type State,
} from "../../../core/types/combo-sim.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import { usePrefs } from "../../store/prefs.ts";
import type { ViewProps } from "../registry";
import {
  type Came,
  cameOf,
  cellOf,
  facingOf,
  letterOn,
  under,
} from "./logic.ts";
import { itemsOf, topOf, Ways } from "./Shapes.tsx";

addMessages({
  en: {
    "combo.board":
      "Challenge Rooms board. Arrow keys or W, A, S, D walk one step; Backspace takes it back.",
    "combo.keys":
      "Challenge Rooms board. Arrow keys or W, A, S, D walk one step; {keys} uses the thing with that number; Backspace takes it back.",
    "combo.walk": "Walked.",
    "combo.glide": "Glided, cells: {n}.",
    "combo.thrown": "A spring threw you.",
    "combo.move": "Block {n} moved.",
    "combo.stuck": "Block {n} can't start: something is in its way.",
    "combo.turn": "Turned turntable {n}.",
    "combo.gem": "Took a gem, {n} left.",
    "combo.sank": "The cell you left sank to height {z}.",
    "combo.at": "Row {row}, column {col}, height {z}.",
    "combo.fan": "Over a fan.",
    "combo.soft": "Soft cell.",
  },
  vi: {
    "combo.board":
      "Bàn Phòng thử thách. Phím mũi tên hoặc W, A, S, D để đi từng bước; Backspace để lùi lại.",
    "combo.keys":
      "Bàn Phòng thử thách. Phím mũi tên hoặc W, A, S, D để đi từng bước; {keys} để dùng thứ mang số đó; Backspace để lùi lại.",
    "combo.walk": "Đã đi.",
    "combo.glide": "Đã lượn {n} ô.",
    "combo.thrown": "Lò xo đã hất bạn đi.",
    "combo.move": "Khối {n} đã chạy.",
    "combo.stuck": "Khối {n} không chạy được: có thứ chắn đường.",
    "combo.turn": "Đã xoay bàn xoay số {n}.",
    "combo.gem": "Đã lấy ngọc, còn {n}.",
    "combo.sank": "Ô vừa rời đi lún xuống độ cao {z}.",
    "combo.at": "Hàng {row}, cột {col}, độ cao {z}.",
    "combo.fan": "Đang ở trên quạt.",
    "combo.soft": "Ô lún được.",
  },
});

/** What is said of a thing with a number once it is used, or when it can't be. */
const WORDS: Partial<Record<Mechanic, { did: string; refused?: string }>> = {
  wheel: { did: "combo.turn" },
  rails: { did: "combo.move", refused: "combo.stuck" },
};

export default function ComboView(props: ViewProps) {
  const { data } = props.level;
  const hall = useMemo(
    () => (levelProblem(data) === undefined ? hallOf(data as ComboData) : null),
    [data],
  );
  return hall ? <ComboBoard play={props} hall={hall} /> : null;
}

function ComboBoard({ play, hall }: { play: ViewProps; hall: Hall }) {
  const t = useT();
  const game = useMemo(() => gameOf(hall), [hall]);
  const { hideAir } = usePrefs();
  const wordsOf = (letter: string) => {
    const tap = hall.taps.find((one) => one.letter === letter);
    return tap && WORDS[tap.mechanic];
  };

  // Only a move forward is flown: Undo and Reset just set the walker back.
  // `null`: the first picture, of a play that is over already.
  const last = useRef<{
    moves: string | null;
    came: Came | null;
    since: number;
  }>({ moves: null, came: null, since: 0 });
  const cameBy = ({ moves, before }: Look<State>) => {
    const old = last.current.moves;
    if (moves !== old) {
      const isOn = old !== null && moves.startsWith(old);
      last.current = {
        moves,
        came: isOn && before ? cameOf(hall, before, moves.slice(-1)) : null,
        since: old === null ? 0 : performance.now(),
      };
    }
    return last.current.came;
  };

  const say = ({ state, moves, before }: Look<State>) => {
    const letter = moves.slice(-1);
    const move = before && cameOf(hall, before, letter)?.move;
    if (!move) return "";
    const { uses, trace } = move;
    const [was, me] = [before, state].map((s) => s.walkers[0]) as [
      State["walkers"][number],
      State["walkers"][number],
    ];
    const z = heightOf(hall, state, me);
    const flown = new Set(trace.walkers[0]?.slice(1).map((s) => s.cell));
    const words = wordsOf(letter);
    const did = [
      words && t(words.did, { n: letter }),
      uses.includes("wind") && t("combo.glide", { n: String(flown.size) }),
      uses.includes("spring") && t("combo.thrown"),
      state.left.length < before.left.length &&
        t("combo.gem", { n: String(state.left.length) }),
    ].filter(Boolean);
    return [
      ...(did.length ? did : [t("combo.walk")]),
      uses.includes("sink") &&
        t("combo.sank", { z: String(state.floor[was.cell]) }),
      t("combo.at", {
        row: String(Math.floor(me.cell / hall.w) + 1),
        col: String((me.cell % hall.w) + 1),
        z: String(z),
      }),
      z > me.z && t("combo.fan"),
      hall.soft.includes(me.cell) && me.z > 0 && t("combo.soft"),
    ]
      .filter(Boolean)
      .join(" ");
  };

  const keys = hall.taps.map(({ letter }) => letter);
  return (
    <RoomBoard
      play={play}
      game={game}
      w={hall.w}
      h={hall.h}
      top={topOf(hall)}
      hasAir={hall.fans.length > 0}
      name={
        keys.length
          ? t("combo.keys", { keys: keys.join(", ") })
          : t("combo.board")
      }
      say={say}
      refused={(letter) => {
        const { refused } = wordsOf(letter) ?? {};
        return refused && t(refused, { n: letter });
      }}
      under={(state) => under(hall, state)}
      cellOf={(state, id) => cellOf(hall, state, id)}
      letterOfTap={(state, id) => letterOn(hall, state, id)}
      letterOfKey={(_, e) => (keys.includes(e.key) ? e.key : undefined)}
      items={(look) =>
        itemsOf(hall, look.state, {
          dir: facingOf(hall, look.moves),
          bump: look.bump,
          came: cameBy(look),
          since: last.current.since,
          isAirHidden: hideAir,
        })
      }
      over={(view, look) =>
        game.isWon(look.state) ? null : (
          <Ways
            key={look.moves}
            hall={hall}
            state={look.state}
            came={cameBy(look)}
            view={view}
          />
        )
      }
    />
  );
}
