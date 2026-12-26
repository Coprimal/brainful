import { useMemo, useRef } from "preact/hooks";
import { DIRS } from "../../../core/room.ts";
import {
  type ComboData,
  FORCE,
  gameOf,
  type Hall,
  hallOf,
  heightOf,
  levelProblem,
  MAX_WATER,
  type Mechanic,
  type State,
} from "../../../core/types/combo-sim.ts";
import { Gauge } from "../../board/parts/gauge";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import { usePrefs } from "../../store/prefs.ts";
import type { ViewProps } from "../registry";
import {
  type Came,
  cameOf,
  cellOf,
  crateLetter,
  facingOf,
  flagsTaken,
  forceOf,
  glidden,
  hasWater,
  isAfloat,
  isDry,
  letterOf,
  letterOn,
  under,
  valveLetter,
  whyNot,
} from "./logic.ts";
import { Beam, itemsOf, topOf, Ways, WaysBack } from "./Shapes.tsx";

addMessages({
  en: {
    "combo.board":
      "Challenge Rooms board. Arrow keys or W, A, S, D walk one step; Backspace takes it back.",
    "combo.keys":
      "Challenge Rooms board. Arrow keys or W, A, S, D walk one step; {keys} uses the thing with that number; Backspace takes it back.",
    "combo.shift": "With Shift the arrow keys use the magnet that way.",
    "combo.valves": "T, Enter or Space turns the valve you stand on.",
    "combo.both": "Each step key moves both walkers the same way.",
    "combo.walk": "Walked.",
    "combo.push": "Pushed a crate.",
    "combo.pushed": "Pushed crate {n}.",
    "combo.glide": "Glided, cells: {n}.",
    "combo.thrown": "A spring threw you.",
    "combo.move": "Block {n} moved.",
    "combo.stuck": "Block {n} can't start: something is in its way.",
    "combo.turn": "Turned turntable {n}.",
    "combo.up": "Crate {n} went up in a bubble.",
    "combo.pop": "The bubble popped, crate {n} is down.",
    "combo.back": "Crate {n} went back.",
    "combo.ride": "Crate {n} went back with you on it.",
    "combo.pulled": "The block came to you.",
    "combo.driven": "The block flew away.",
    "combo.water": "Turned the valve: the water stands at {n}.",
    "combo.none": "The magnet moves nothing that way.",
    "combo.0.up": "The lifts with a diamond went up.",
    "combo.0.down": "The lifts with a diamond went down.",
    "combo.1.up": "The lifts with a ring went up.",
    "combo.1.down": "The lifts with a ring went down.",
    "combo.held": "Something on top holds this crate down.",
    "combo.last": "The bubble can't pop: something stands on it.",
    "combo.new": "This crate has no push to go back from.",
    "combo.taken":
      "The old place of this crate is not free, or not as high as it was.",
    "combo.hidden": "Another block is in between.",
    "combo.land": "There is no place to land that way.",
    "combo.gem": "Took a gem, {n} left.",
    "combo.sank": "The cell you left sank to height {z}.",
    "combo.at": "Row {row}, column {col}, height {z}.",
    "combo.fan": "Over a fan.",
    "combo.soft": "Soft cell.",
    "combo.swim": "Swimming.",
    "combo.on": "Valve {n}.",
    "combo.flags": "Flags taken: {n} of {all}.",
  },
  vi: {
    "combo.board":
      "Bàn Phòng thử thách. Phím mũi tên hoặc W, A, S, D để đi từng bước; Backspace để lùi lại.",
    "combo.keys":
      "Bàn Phòng thử thách. Phím mũi tên hoặc W, A, S, D để đi từng bước; {keys} để dùng thứ mang số đó; Backspace để lùi lại.",
    "combo.shift": "Giữ thêm Shift để dùng nam châm về hướng phím mũi tên.",
    "combo.valves": "T, Enter hoặc phím cách để xoay van dưới chân.",
    "combo.both": "Mỗi lần bấm, cả hai cùng đi một hướng.",
    "combo.walk": "Đã đi.",
    "combo.push": "Đã đẩy thùng.",
    "combo.pushed": "Đã đẩy thùng {n}.",
    "combo.glide": "Đã lượn {n} ô.",
    "combo.thrown": "Lò xo đã hất bạn đi.",
    "combo.move": "Khối {n} đã chạy.",
    "combo.stuck": "Khối {n} không chạy được: có thứ chắn đường.",
    "combo.turn": "Đã xoay bàn xoay số {n}.",
    "combo.up": "Bong bóng đã nâng thùng {n} lên.",
    "combo.pop": "Bong bóng vỡ, thùng {n} rơi xuống.",
    "combo.back": "Thùng {n} đã quay về.",
    "combo.ride": "Thùng {n} đã quay về, chở theo bạn.",
    "combo.pulled": "Khối đã bay tới cạnh bạn.",
    "combo.driven": "Khối đã bay ra xa.",
    "combo.water": "Đã xoay van: nước ở mức {n}.",
    "combo.none": "Nam châm không dời được gì về hướng đó.",
    "combo.0.up": "Các bệ hình thoi đã nâng lên.",
    "combo.0.down": "Các bệ hình thoi đã hạ xuống.",
    "combo.1.up": "Các bệ hình vòng tròn đã nâng lên.",
    "combo.1.down": "Các bệ hình vòng tròn đã hạ xuống.",
    "combo.held": "Thùng này đang bị thứ khác đè lên.",
    "combo.last": "Bong bóng chưa vỡ được: có thứ khác đè lên nó.",
    "combo.new": "Thùng này chưa có cú đẩy nào để quay về.",
    "combo.taken":
      "Chỗ cũ của thùng này chưa trống, hoặc không còn cao như trước.",
    "combo.hidden": "Có khối khác chắn ở giữa.",
    "combo.land": "Hướng đó không có chỗ nào để đáp xuống.",
    "combo.gem": "Đã lấy ngọc, còn {n}.",
    "combo.sank": "Ô vừa rời đi lún xuống độ cao {z}.",
    "combo.at": "Hàng {row}, cột {col}, độ cao {z}.",
    "combo.fan": "Đang ở trên quạt.",
    "combo.soft": "Ô lún được.",
    "combo.swim": "Đang bơi.",
    "combo.on": "Van số {n}.",
    "combo.flags": "Đã tới {n} trên {all} lá cờ.",
  },
});

type Event = (hall: Hall, came: Came) => string | undefined;

/** The box that a move made without a flight: pushed, or gone back. */
const shifted = ({ before, move }: Came): number =>
  move.state.boxes.findIndex((b, n) => b.cell !== before.boxes[n]?.cell);

/** What is said of a mechanic that a move used; `{n}` is the letter. */
const DID: Partial<Record<Mechanic, Event>> = {
  wheel: () => "combo.turn",
  rails: () => "combo.move",
  bubble: (_, { move }) => (move.state.up < 0 ? "combo.pop" : "combo.up"),
  rewind: (_, { before, move }) =>
    before.walkers.some((o, i) => o.cell !== move.state.walkers[i]?.cell)
      ? "combo.ride"
      : "combo.back",
  magnet: ({ boxes }, { move }) =>
    boxes[Number(Object.keys(move.trace.boxes)[0])]?.kind === "+"
      ? "combo.pulled"
      : "combo.driven",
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
  const hasBacks = hall.taps.some(({ mechanic }) => mechanic === "rewind");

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

  /** Where a walker is, and what is special there. */
  const placeOf = (state: State, me: State["walkers"][number]) => {
    const { cell } = me;
    const z = heightOf(hall, state, me);
    return [
      t("combo.at", {
        row: String(Math.floor(cell / hall.w) + 1),
        col: String((cell % hall.w) + 1),
        z: String(z),
      }),
      z > me.z && t("combo.fan"),
      hall.soft.includes(cell) && me.z > 0 && t("combo.soft"),
      isAfloat(state, me) && t("combo.swim"),
      letterOf(hall, "water", cell) !== undefined &&
        isDry(state, cell) &&
        t("combo.on", { n: hall.items[cell] ?? "" }),
    ];
  };

  const say = ({ state, moves, before }: Look<State>) => {
    const letter = moves.slice(-1);
    const came = before && cameOf(hall, before, letter);
    if (!came) return "";
    const { uses } = came.move;
    const isStep = DIRS.some((dir) => dir === letter);
    const pushed = isStep ? shifted(came) : -1;
    const digit = crateLetter(hall, pushed);
    const did = [
      ...uses.map((mechanic) => {
        const words = DID[mechanic]?.(hall, came);
        return words && t(words, { n: letter });
      }),
      pushed >= 0 &&
        (digit ? t("combo.pushed", { n: digit }) : t("combo.push")),
      uses.includes("wind") &&
        t("combo.glide", { n: String(glidden(hall, came)) }),
      uses.includes("spring") && t("combo.thrown"),
      uses.includes("water") && t("combo.water", { n: String(state.water) }),
      state.left.length < before.left.length &&
        t("combo.gem", { n: String(state.left.length) }),
    ].filter(Boolean);
    return [
      ...(did.length ? did : [t("combo.walk")]),
      ...state.raised.map(
        (isUp, n) =>
          isUp !== before.raised[n] && t(`combo.${n}.${isUp ? "up" : "down"}`),
      ),
      ...hall.soft.map(
        (cell) =>
          state.floor[cell] !== before.floor[cell] &&
          t("combo.sank", { z: String(state.floor[cell]) }),
      ),
      ...state.walkers.flatMap((me) => placeOf(state, me)),
      state.walkers.length > 1 &&
        t("combo.flags", {
          n: String(flagsTaken(hall, state)),
          all: String(hall.flags.length),
        }),
    ]
      .filter(Boolean)
      .join(" ");
  };

  const keys = hall.taps.map(({ letter }) => letter);
  // The number on a valve is that of the water, not its key.
  const named = hall.taps
    .filter(({ mechanic }) => mechanic !== "water")
    .map(({ letter }) => letter);
  const isWet = hasWater(hall);
  const isTwo = hall.starts.length > 1;
  return (
    <RoomBoard
      play={play}
      game={game}
      w={hall.w}
      h={hall.h}
      top={topOf(hall)}
      hasAir={hall.fans.length > 0}
      name={[
        named.length
          ? t("combo.keys", { keys: named.join(", ") })
          : t("combo.board"),
        isWet && t("combo.valves"),
        isTwo && t("combo.both"),
        hall.hasMagnet && t("combo.shift"),
      ]
        .filter(Boolean)
        .join(" ")}
      say={say}
      refused={(letter) => {
        if (forceOf(letter)) return t("combo.none");
        const tap = hall.taps.find((one) => one.letter === letter);
        return tap?.mechanic === "rails"
          ? t("combo.stuck", { n: letter })
          : undefined;
      }}
      why={(letter, state) => {
        const reason = whyNot(hall, state, letter);
        return reason && t(`combo.${reason}`);
      }}
      under={(state) => under(hall, state)}
      cellOf={(state, id) => cellOf(hall, state, id)}
      letterOfTap={(state, id, last) => letterOn(hall, state, id, last)}
      letterOfKey={(state, e) =>
        isWet && ["t", "enter", " "].includes(e.key.toLowerCase())
          ? valveLetter(hall, state)
          : keys.includes(e.key)
            ? e.key
            : undefined
      }
      hasArrows={isTwo}
      letterOfShift={hall.hasMagnet ? (dir) => FORCE[dir] : undefined}
      items={(look) =>
        itemsOf(hall, look.state, {
          dir: facingOf(hall, look.moves),
          moves: look.moves,
          bump: look.bump,
          came: cameBy(look),
          since: last.current.since,
          isAirHidden: hideAir,
        })
      }
      over={(view, look) => (
        <>
          {!game.isWon(look.state) && (
            <Ways
              key={look.moves}
              hall={hall}
              state={look.state}
              came={cameBy(look)}
              view={view}
            />
          )}
          <Beam hall={hall} state={look.state} bump={look.bump} view={view} />
        </>
      )}
      ways={
        // Only what goes back has a way that can be hidden: no switch without.
        hasBacks
          ? (view, look) => (
              <WaysBack
                hall={hall}
                state={look.state}
                came={cameBy(look)}
                since={last.current.since}
                view={view}
              />
            )
          : undefined
      }
    >
      {isWet
        ? ({ state }) => <Gauge water={state.water} max={MAX_WATER} />
        : undefined}
    </RoomBoard>
  );
}
