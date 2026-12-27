import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import type { GearsData, Run } from "../../../core/types/gears-sim.ts";
import { markKeys } from "../../board/keys";
import { prefersStill } from "../../help/script.ts";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  type Board,
  cycle,
  hint,
  isHintFree,
  isWon,
  newBoard,
  place,
  putBack,
  runOf,
  sizesOf,
  stagesOf,
  undo,
} from "./logic.ts";
import { type Place, type Places, placesOf, UNIT, WIDTH } from "./places.ts";
import { type Held, placeOf, Scene, useMotion } from "./Shapes.tsx";

// The "gears" board (Gears): gears are dragged from the tray on to pegs, or
// tapped and then the peg. Preact renders what the player changes; the turning
// is a loop of its own (`useMotion`), which renders nothing.

addMessages({
  en: {
    "gears.board":
      "Gears board. Arrow keys choose a peg. Space or Enter puts the next size that fits on it, or empties it. Delete empties it, Backspace takes back the last move.",
    "gears.jam": "Stuck: the two gears at the X want to turn the same way.",
    "gears.wrong": "A bell is turning against its arrow.",
    "gears.woken": "A sleeping gear has been woken.",
    "gears.connect": "Connect the motor to every bell.",
    "gears.won": "Done! It rings.",
    "gears.taken": "There is a gear on this peg already.",
    "gears.wall": "No room: this gear would go over the edge.",
    "gears.gear": "No room: this gear would lie on another one.",
    "gears.none": "No gear fits here.",
    "gears.again":
      "Tap another peg to move it, tap the gear again to put it away.",
    "gears.back": "This gear was in the wrong place: back to the tray.",
    "gears.peg": "Peg {n}: {gear}.",
    "gears.size.none": "empty",
    "gears.size.small": "small gear",
    "gears.size.medium": "medium gear",
    "gears.size.large": "large gear",
    "gears.bell.0": "Bell {n} stands still.",
    "gears.bell.right": "Bell {n} turns the right way.",
    "gears.bell.wrong": "Bell {n} turns the wrong way.",
  },
  vi: {
    "gears.board":
      "Bàn Bánh răng. Phím mũi tên để chọn trục. Phím cách hoặc Enter để đặt cỡ bánh tiếp theo vừa chỗ, hoặc bỏ trống. Delete để bỏ trống, Backspace để lùi lại một bước.",
    "gears.jam": "Kẹt: hai bánh ở dấu X muốn quay cùng chiều.",
    "gears.wrong": "Chuông đang quay ngược với mũi tên.",
    "gears.woken": "Bánh ngủ bị đánh thức.",
    "gears.connect": "Nối động cơ tới chuông.",
    "gears.won": "Xong! Chuông đã reo.",
    "gears.taken": "Trục này đã có bánh.",
    "gears.wall": "Không đủ chỗ: bánh này vướng mép bàn.",
    "gears.gear": "Không đủ chỗ: bánh này đè lên bánh khác.",
    "gears.none": "Không bánh nào vừa chỗ này.",
    "gears.again": "Chạm trục khác để dời, chạm lại bánh để cất.",
    "gears.back": "Bánh này đặt sai chỗ, cất lại khay.",
    "gears.peg": "Trục {n}: {gear}.",
    "gears.size.none": "trống",
    "gears.size.small": "bánh nhỏ",
    "gears.size.medium": "bánh vừa",
    "gears.size.large": "bánh lớn",
    "gears.bell.0": "Chuông {n} đứng yên.",
    "gears.bell.right": "Chuông {n} quay đúng chiều.",
    "gears.bell.wrong": "Chuông {n} quay ngược chiều.",
  },
});

/** From the last gear to the end (ms): the win is seen before the shell says it. */
const WIN = 700;
/** Before the first gear of a shown solution, and between two (ms). */
const LOOK = 500;
const NEXT = 1100;
/** How far a press may stray and still be a tap. */
const TAP = 6;
/** How far from a peg a tap, and the middle of a dropped gear, still reach it. */
const REACH = 26;
const DROP = 30;
/** What of the tray's edge still counts as the tray. */
const EDGE = 10;
/** Least reach of a gear on the screen (px): a finger's 44 across. */
const NEAR = 22;

type Drag = {
  /** The pointer's. */
  id: number;
  gear: number;
  from: Place;
  /** From the pointer to the middle of the gear. */
  hold: Place;
  /** Null until it is more than a tap. */
  held: Held | null;
  /** The gear chosen before this press. */
  was: number | null;
};

type Play = {
  board: Board;
  /** The gear the next tap places. */
  chosen: number | null;
  hinted: number | null;
  drag: Drag | null;
  top: number | null;
  /** The peg the keys are on. */
  peg: number | null;
  /** In place of the line that the board has by itself; `n`: said again. */
  said: { key: string; n: number } | null;
};

/** Nothing goes on: no drag, no choice, no hint, no words. */
const IDLE = { chosen: null, hinted: null, drag: null, said: null };

const farOf = (a: Place, b: Place) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The nearest thing, by how far off each is: 0 or less is on it. */
function hitOf(offs: number[]): number | null {
  const least = Math.min(...offs);
  return least <= 0 ? offs.indexOf(least) : null;
}
const pegAt = ({ pegs, floor }: Places, at: Place, reach: number) =>
  at[1] > floor ? null : hitOf(pegs.map((peg) => farOf(peg, at) - reach));

/** The nearest peg above (-1) or below (1), rather straight than sideways. */
function pegBeyond({ pegs }: GearsData, from: number, by: number): number {
  const offs = pegs.map(([x, y]) => {
    const down = (y - pegs[from][1]) * by;
    return down > 0 ? down + 2 * Math.abs(x - pegs[from][0]) : Infinity;
  });
  const least = Math.min(...offs);
  return least < Infinity ? offs.indexOf(least) : from;
}

/** A size beside the others of its tray, as the written hints name it. */
function sizeName({ tray }: GearsData, r: number) {
  if (!r) return "none";
  if (r === Math.min(...tray)) return "small";
  return r === Math.max(...tray) ? "large" : "medium";
}

/** What is wrong with a board, as a message; null when it is won. */
function lineOf({ bells, still }: GearsData, { ways, jams }: Run) {
  if (jams.length > 0) return "gears.jam";
  const turns = ways.slice(1, 1 + bells.length);
  if (turns.some((way, i) => way && way !== bells[i][3])) return "gears.wrong";
  if (still.some((_, i) => ways[1 + bells.length + i])) return "gears.woken";
  return turns.includes(0) ? "gears.connect" : null;
}

/** Once for each press of a button of the shell, before the paint. */
function useBump(key: number, does: () => void) {
  const last = useRef(key);
  useLayoutEffect(() => {
    if (key === last.current) return;
    last.current = key;
    does();
  }, [key]);
}

function useHidden(): boolean {
  const [isHidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const look = () => setHidden(document.hidden);
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  return isHidden;
}

export default function GearsView(props: ViewProps) {
  const { level, mode, submission, revealed, paused } = props;
  const { onCanUndo, onHintIdle } = props;
  const d = level.data as GearsData;
  const t = useT();
  const review = mode === "review";
  const isStill = prefersStill();
  const isStopped = useHidden() || paused;
  const places = useMemo(() => placesOf(d), [d]);
  /** The pegs in reading order, for the keys. */
  const order = useMemo(() => {
    const { pegs } = d;
    return [...pegs.keys()].sort(
      (a, b) => pegs[a][1] - pegs[b][1] || pegs[a][0] - pegs[b][0],
    );
  }, [d]);
  const stages = useMemo(
    () => (review ? stagesOf(d, submission) : []),
    [review, d, submission],
  );
  const latest = useRef(props);
  latest.current = props;
  const boardRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // A ref, for two events between two renders.
  const now = useRef<Play>(undefined as unknown as Play);
  now.current ??= {
    board: review && !revealed ? stages[stages.length - 1] : newBoard(d),
    ...IDLE,
    top: null,
    peg: null,
  };
  const [, render] = useState(0);
  const set = (change: Partial<Play>) => {
    now.current = { ...now.current, ...change };
    render((n) => n + 1);
  };
  const show = (board: Board, more: Partial<Play> = {}) =>
    set({ board, ...IDLE, ...more });
  const say = (key: string): Partial<Play> => ({
    said: { key, n: (now.current.said?.n ?? 0) + 1 },
  });
  const { board, chosen, hinted, drag, top, said } = now.current;
  const peg = review ? null : now.current.peg;
  const run = useMemo(() => runOf(board), [board]);

  // ---- What goes on by itself. ----

  const isCheering = review && run.isWon;
  useMotion(svgRef, board, !isStopped && !isStill, isCheering);

  // Apart from the loop, which sleeps where less motion is asked for.
  const isEnding = !review && !isStopped && !drag && run.isWon;
  useLayoutEffect(() => {
    if (!isEnding) return;
    const timer = setTimeout(
      () => latest.current.onSubmit({ on: sizesOf(board) }),
      WIN,
    );
    return () => clearTimeout(timer);
  }, [isEnding, board]);

  useLayoutEffect(() => {
    if (!review) return;
    // A win just played keeps its gears, and how far they have turned.
    if (!revealed && isWon(now.current.board)) show(now.current.board);
    else show(stages[revealed && !prefersStill() ? 0 : stages.length - 1]);
  }, [review, revealed, stages]);

  const stage = revealed ? stages.indexOf(board) : -1;
  const next = stage < 0 || isStopped ? undefined : stages[stage + 1];
  useEffect(() => {
    if (!next) return;
    const timer = setTimeout(() => show(next), stage > 0 ? NEXT : LOOK);
    return () => clearTimeout(timer);
  }, [next]);

  // ---- The shell. ----

  const canUndo = !review && board.past.length > 0;
  useLayoutEffect(() => onCanUndo(canUndo), [canUndo, onCanUndo]);
  const isFree = isHintFree(board);
  useLayoutEffect(() => onHintIdle(isFree), [isFree, onHintIdle]);

  const cancel = () => {
    if (now.current.drag) set({ drag: null, chosen: null });
  };
  useLayoutEffect(() => {
    if (isStopped) cancel();
  }, [isStopped]);

  const back = () => !review && show(undo(now.current.board));
  useBump(props.resetKey, () => show(newBoard(d)));
  useBump(props.undoKey, back);
  useBump(props.hintKey, () => {
    if (review) return;
    const { board } = now.current;
    const got = hint(board);
    if (!got) return cancel();
    const { gear, peg } = got.step;
    show(got.board, {
      hinted: gear,
      // For who can't see the ring: the words are about this peg.
      peg: peg ?? board.on.indexOf(gear),
      ...(peg === null && say("gears.back")),
    });
  });

  // ---- Pointer. ----

  const move = (gear: number, to: number) => {
    const got = place(now.current.board, gear, to);
    if (typeof got !== "string") show(got);
    else set({ drag: null, hinted: null, ...say(`gears.${got}`) });
  };
  /** Board units in a px, and the pointer in them. */
  const spotOf = (e: PointerEvent) => {
    const box = svgRef.current?.getBoundingClientRect();
    const unit = WIDTH / (box?.width || WIDTH);
    const x = (e.clientX - (box?.left ?? 0)) * unit;
    const y = (e.clientY - (box?.top ?? 0)) * unit;
    return { unit, at: [x, y] as Place };
  };
  /** The held gear at this event; null while the press may still be a tap. */
  const heldAt = (e: PointerEvent, { gear, from, hold, held }: Drag) => {
    const { at } = spotOf(e);
    if (!held && farOf(at, from) < TAP) return null;
    const middle: Place = [at[0] + hold[0], at[1] + hold[1]];
    return { gear, at: middle, over: pegAt(places, middle, DROP) };
  };

  const onPointerDown = (e: PointerEvent) => {
    const { board, chosen, drag } = now.current;
    if (e.button !== 0 || review || paused) return;
    // A second finger. The same pointer again: its end was missed.
    if (drag && drag.id !== e.pointerId) return;
    const { unit, at } = spotOf(e);
    const spots = d.tray.map((_, gear) => placeOf(board, places, gear));
    const gear = hitOf(
      d.tray.map(
        (r, i) => farOf(spots[i], at) - Math.max(r * UNIT + 4, NEAR * unit),
      ),
    );
    if (gear === null) {
      if (chosen === null) return;
      const to = pegAt(places, at, REACH);
      if (to === null) show(board);
      else move(chosen, to);
      return;
    }
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // A pointer made by a script has no capture; its events still arrive.
    }
    const [x, y] = spots[gear];
    const hold: Place = [x - at[0], y - at[1]];
    show(board, {
      chosen: gear,
      top: gear,
      drag: { id: e.pointerId, gear, from: at, hold, held: null, was: chosen },
    });
  };
  const onPointerMove = (e: PointerEvent) => {
    const { drag } = now.current;
    if (drag?.id !== e.pointerId) return;
    const held = heldAt(e, drag);
    if (held) set({ drag: { ...drag, held } });
  };
  const onPointerUp = (e: PointerEvent) => {
    const { board, drag } = now.current;
    if (drag?.id !== e.pointerId) return;
    const { gear, was } = drag;
    const held = heldAt(e, drag);
    if (held) {
      set({ chosen: null });
      if (held.over !== null) move(gear, held.over);
      else if (held.at[1] > places.floor - EDGE) show(putBack(board, gear));
      else show(board);
    } else if (was === gear) show(putBack(board, gear));
    else
      set({ drag: null, ...(board.on.includes(gear) && say("gears.again")) });
  };
  const onPointerLost = (e: PointerEvent) => {
    if (now.current.drag?.id === e.pointerId) cancel();
  };

  // ---- Keys. ----

  /** The first press only shows where the keys are. */
  const go = (to: (peg: number) => number | undefined) => {
    const { peg } = now.current;
    set({ peg: peg === null ? order[0] : (to(peg) ?? peg), said: null });
  };
  const step = (by: number) => go((peg) => order[order.indexOf(peg) + by]);
  const turnSize = () => {
    const { board, peg } = now.current;
    if (peg === null) return step(0);
    const got = cycle(board, peg);
    const isBare = got === board && board.on[peg] === null;
    show(got, isBare ? say("gears.none") : {});
  };
  const empty = () => {
    const { board, peg } = now.current;
    const gear = peg === null ? null : board.on[peg];
    if (gear !== null) show(putBack(board, gear));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (review || paused || now.current.drag) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    markKeys(boardRef.current, e.key);
    const does = {
      ArrowLeft: () => step(-1),
      ArrowRight: () => step(1),
      ArrowUp: () => go((peg) => pegBeyond(d, peg, -1)),
      ArrowDown: () => go((peg) => pegBeyond(d, peg, 1)),
      " ": () => !e.repeat && turnSize(),
      Enter: () => !e.repeat && turnSize(),
      Delete: empty,
      Backspace: back,
    }[e.key];
    if (!does) return;
    e.preventDefault();
    // Space belongs to whatever has the focus, so the board takes it.
    boardRef.current?.focus({ preventScroll: true });
    does();
  };

  // ---- Words. ----

  const line = said?.key ?? (isCheering ? "gears.won" : lineOf(d, run));
  const words = () => line && <span key={`${line} ${said?.n}`}>{t(line)}</span>;
  const pegWords = (peg: number) =>
    t("gears.peg", {
      n: String(order.indexOf(peg) + 1),
      gear: t(`gears.size.${sizeName(d, sizesOf(board)[peg])}`),
    });
  const bellWords = (wants: number, i: number) => {
    const way = run.jams.length > 0 ? 0 : run.ways[1 + i];
    const does = way && (way === wants ? "right" : "wrong");
    return t(`gears.bell.${does}`, { n: String(i + 1) });
  };

  return (
    <div class="gears">
      <div
        ref={boardRef}
        class="gears__stage"
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("gears.board")}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
      >
        <svg
          ref={svgRef}
          class="bf-grid gears-scene gears__svg"
          viewBox={`0 0 ${WIDTH} ${places.height}`}
          data-state={review ? "review" : drag ? "drag" : "play"}
          aria-hidden="true"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerLost}
          onLostPointerCapture={onPointerLost}
        >
          <Scene
            {...{ board, places, chosen, hinted, top, peg, isStill }}
            held={drag?.held}
          />
        </svg>
      </div>
      <p class="gears__line" aria-hidden="true">
        {words()}
      </p>
      <div class="sr-only" aria-live="polite">
        <p>{words()}</p>
        <p>{peg !== null && pegWords(peg)}</p>
        <p>
          {d.bells.map(([, , , wants], i) => bellWords(wants, i)).join(" ")}
        </p>
      </div>
    </div>
  );
}
