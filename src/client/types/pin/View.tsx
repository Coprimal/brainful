import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Outcome, PinData, Side } from "../../../core/types/pin-sim.ts";
import { study } from "../../../core/types/pin-solve.ts";
import { tick as buzz } from "../../board/haptic";
import { markKeys } from "../../board/keys";
import { LostCard } from "../../board/LostCard.tsx";
import { prefersStill } from "../../help/script.ts";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  advance,
  ask,
  type Board,
  boardAfter,
  choose,
  isAwake,
  isHintFree,
  isOpen,
  isOver,
  newBoard,
  pullPin,
  pullsOf,
  TICK,
  undo,
} from "./logic.ts";
import { HEIGHT, type Place, pinAt, WIDTH } from "./places.ts";
import { mark, nodesOf, paint, Scene } from "./Shapes.tsx";

// The "pin" board (Pull the Pin): a press pulls a pin at once, at any moment.
// logic.ts knows all that happens in a tick; here is the loop that gives it
// its ticks and draws, the pointer, the keys and the words. Nothing is
// rendered per frame, only when there is something to say.

addMessages({
  en: {
    "pin.board":
      "Pull the Pin board. Left and right choose a pin, Space or Enter pulls it. Backspace takes back the last pull.",
    "pin.d": "Pin {n}, in the floor. In its room: {things}.",
    "pin.l": "Pin {n}, to the left. In its room: {things}.",
    "pin.r": "Pin {n}, to the right. In its room: {things}.",
    "pin.has.a": "the acorn",
    "pin.has.f": "fire",
    "pin.has.g": "a gem",
    "pin.has.w": "water",
    "pin.has.none": "nothing",
    "pin.pulled": "Pin pulled.",
    "pin.empty": "Pin pulled. Nothing falls.",
    "pin.putOut": "Water put out a fire.",
    "pin.taken": "Gem taken.",
    "pin.back": "One pull taken back.",
    "pin.hint": "Pull the marked pin.",
    "pin.noway": "No way on from here. Undo to go back.",
    "pin.burnt": "The acorn burned",
    "pin.basket": "The basket burned",
    "pin.gone": "The acorn is gone",
    "pin.short": "A gem is missing",
  },
  vi: {
    "pin.board":
      "Bàn Rút chốt. Phím trái và phải để chọn chốt, phím cách hoặc Enter để rút. Backspace để lùi lại một lần rút.",
    "pin.d": "Chốt {n}, dưới sàn. Trong phòng có: {things}.",
    "pin.l": "Chốt {n}, bên trái. Trong phòng có: {things}.",
    "pin.r": "Chốt {n}, bên phải. Trong phòng có: {things}.",
    "pin.has.a": "hạt dẻ",
    "pin.has.f": "lửa",
    "pin.has.g": "ngọc",
    "pin.has.w": "nước",
    "pin.has.none": "không có gì",
    "pin.pulled": "Đã rút chốt.",
    "pin.empty": "Đã rút chốt. Không có gì rơi.",
    "pin.putOut": "Nước đã dập tắt lửa.",
    "pin.taken": "Đã lấy ngọc.",
    "pin.back": "Đã lùi lại một lần rút.",
    "pin.hint": "Hãy rút chốt được đánh dấu.",
    "pin.noway": "Từ đây hết cách rồi. Hãy hoàn tác để quay lại.",
    "pin.burnt": "Hạt dẻ cháy mất rồi",
    "pin.basket": "Giỏ cháy mất rồi",
    "pin.gone": "Mất hạt dẻ rồi",
    "pin.short": "Còn thiếu ngọc",
  },
});

/** Most of a frame that counts (ms): after a long one it goes on, no jump. */
const FRAME = 50;
/** How far from a pin a press still pulls it (px): a finger's 44 across. */
const NEAR = 22;

/** The messages to say, one after the other; `pin`: about this one. */
type Words = {
  keys: string[];
  pin?: { n: number; side: Side; things: string };
};
/** `line` stands under the board; `heard` is for screen readers. */
type Said = { line: string | null; heard: Words | null; n: number };
const SILENT: Said = { line: null, heard: null, n: 0 };

type Tell = {
  /** `line`: left out, the one under the board stays; null: it goes. */
  say(heard: Words | null, line?: string | null): void;
  solved(pulls: readonly number[]): void;
  restarted(): void;
  /** After all that can change them: whether Undo is on, a hint free, and the
   * loss that is shown. */
  can(undo: boolean, freeHint: boolean, lost: Outcome | null): void;
};

/** Everything of one mounted board that is not rendered. */
function run(svg: SVGSVGElement, d: PinData, tell: Tell) {
  const nodes = nodesOf(svg);
  const all = study(d);
  const off = new AbortController();
  const { signal } = off;
  let b = newBoard(d);
  let chosen: number | null = null;
  let paused = false;
  /** The frame asked for; 0: the loop sleeps. */
  let raf = 0;
  let last = 0;
  /** The part of a tick that is not played yet. */
  let rest = 0;
  let still = prefersStill();

  // ---- The loop ----

  const isStopped = () => paused || document.hidden || signal.aborted;
  const wake = () => {
    if (raf || isStopped()) return;
    last = performance.now();
    still = prefersStill();
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  // `raf` stays set while it runs, so nothing in it asks for a second one.
  function frame(now: number) {
    rest += Math.min(FRAME, Math.max(0, now - last)) / TICK;
    last = now;
    for (; rest >= 1; rest--) if (advance(b, still) && !b.film) ended();
    if (b.film) mark(nodes, b);
    paint(nodes, b, rest);
    raf = isAwake(b) && !isStopped() ? requestAnimationFrame(frame) : 0;
  }

  /** After an event: the pins, and the shell's buttons. */
  const changed = () => {
    mark(nodes, b, chosen, pinUnder(hover));
    // A board that starts under an open dialog gets no frame to be drawn in.
    if (!raf) paint(nodes, b, rest);
    const canUndo = isOpen(b) && b.pulls.length > 0;
    tell.can(canUndo, isHintFree(b, all), isOver(b) ? b.state.out : null);
    wake();
  };
  const ended = () => {
    if (b.state.out === "solved") tell.solved([...b.pulls]);
    changed();
  };
  const show = (next: Board) => {
    b = next;
    chosen = null;
    tell.say(null, null);
    changed();
  };
  const again = () => {
    show(newBoard(d));
    tell.restarted();
  };

  // ---- Actions ----

  const use = (pin: number, kind = "") => {
    if (paused || !isOpen(b)) return;
    const steps = pullPin(b, pin);
    if (!steps) return;
    const keys = [steps.length > 0 ? "pin.pulled" : "pin.empty"];
    if (steps.some((s) => s.putOut > 0)) keys.push("pin.putOut");
    if (steps.some((s) => s.taken > 0)) keys.push("pin.taken");
    tell.say({ keys }, null);
    buzz(kind);
    changed();
  };

  // ---- Pointer ----

  /** On the page. */
  type Spot = { clientX: number; clientY: number };
  /** The mouse, over the board. */
  let hover: Spot | null = null;
  /** The pin that a press there would pull. */
  function pinUnder(at: Spot | null): number | null {
    let pin: number | null = null;
    if (at && isOpen(b) && b.state.out === "play") {
      const box = svg.getBoundingClientRect();
      const unit = WIDTH / (box.width || WIDTH);
      const p: Place = [
        (at.clientX - box.left) * unit,
        (at.clientY - box.top) * unit,
      ];
      pin = pinAt(b.places, b.state.pins, p, NEAR * unit);
    }
    svg.toggleAttribute("data-hit", pin !== null);
    return pin;
  }
  const point = (at: Spot | null) => {
    hover = at;
    mark(nodes, b, chosen, pinUnder(at));
  };
  svg.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      const pin = pinUnder(e);
      if (pin !== null) use(pin, e.pointerType);
    },
    { signal },
  );
  svg.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "mouse") point(e);
    },
    { signal },
  );
  svg.addEventListener("pointerleave", () => point(null), { signal });
  document.addEventListener(
    "visibilitychange",
    () => (document.hidden ? stop() : wake()),
    { signal },
  );

  changed();
  return {
    again,
    reset: () => show(newBoard(d)),
    /** The solved board, or with `film` the way there, over and over. A win
     * just played is left to land. */
    review(pulls: readonly number[], film: boolean) {
      if (film) show(newBoard(d, pulls));
      else if (b.film || b.state.out !== "solved") show(boardAfter(d, pulls));
    },
    undo() {
      if (paused || !undo(b)) return;
      tell.say({ keys: ["pin.back"] }, null);
      changed();
    },
    hint() {
      if (!isOpen(b)) return;
      const key = ask(b, all) === "pull" ? "pin.hint" : "pin.noway";
      tell.say({ keys: [key] }, key);
      changed();
    },
    /** The next pin to the right or the left. */
    choose(by: 1 | -1) {
      const pin = isOpen(b) ? choose(b, chosen, by) : null;
      if (pin === null) return;
      chosen = pin;
      const { room, side } = b.layout.pins[pin];
      const things = b.state.rooms[room];
      tell.say({ keys: [], pin: { n: pin + 1, side, things } });
      changed();
    },
    act() {
      if (isOver(b)) again();
      else if (chosen !== null && b.state.pins[chosen]) use(chosen);
      else this.choose(1);
    },
    pause(on: boolean) {
      paused = on;
      if (on) stop();
      else wake();
    },
    end() {
      off.abort();
      stop();
    },
  };
}

export default function PinView(props: ViewProps) {
  const { level, mode, submission, revealed, paused } = props;
  const { resetKey, undoKey, hintKey } = props;
  const d = level.data as PinData;
  const t = useT();
  const review = mode === "review";
  const [said, setSaid] = useState(SILENT);
  const [lost, setLost] = useState<Outcome | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const board = useRef<ReturnType<typeof run> | null>(null);
  const latest = useRef(props);
  latest.current = props;

  // Before the paint, all of them: the frame of a click already shows it.
  useLayoutEffect(() => {
    if (!svgRef.current) return;
    const made = run(svgRef.current, d, {
      say: (heard, line) =>
        setSaid((s) => ({
          line: line === undefined ? s.line : line,
          heard,
          n: s.n + 1,
        })),
      solved: (pulls) => latest.current.onSubmit({ pulls }),
      restarted: () => latest.current.onRestart(),
      can: (undo, freeHint, loss) => {
        setLost(loss);
        latest.current.onCanUndo(undo);
        latest.current.onHintIdle(freeHint);
      },
    });
    board.current = made;
    return () => made.end();
  }, [d]);

  useLayoutEffect(() => {
    if (review) board.current?.review(pullsOf(submission), revealed);
  }, [review, d, submission, revealed]);

  useLayoutEffect(() => board.current?.pause(paused), [paused, d]);

  const lastReset = useRef(resetKey);
  useLayoutEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    board.current?.reset();
  }, [resetKey]);

  const lastUndo = useRef(undoKey);
  useLayoutEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    board.current?.undo();
  }, [undoKey]);

  const lastHint = useRef(hintKey);
  useLayoutEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    board.current?.hint();
  }, [hintKey]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    markKeys(boardRef.current, e.key);
    const now = board.current;
    const does = {
      ArrowLeft: () => now?.choose(-1),
      ArrowRight: () => now?.choose(1),
      Backspace: () => now?.undo(),
      " ": () => !e.repeat && now?.act(),
      Enter: () => !e.repeat && now?.act(),
    }[e.key];
    if (!does) return;
    e.preventDefault();
    // Space belongs to whatever has the focus, so the board takes it.
    boardRef.current?.focus({ preventScroll: true });
    does();
  };

  /** The button goes, so the board takes the focus. */
  const playAgain = () => {
    board.current?.again();
    boardRef.current?.focus({ preventScroll: true });
  };

  const wordsOf = ({ keys, pin }: Words) => {
    if (!pin) return keys.map((key) => t(key)).join(" ");
    const things = [...pin.things].map((thing) => t(`pin.has.${thing}`));
    return t(`pin.${pin.side}`, {
      n: String(pin.n),
      things: things.join(", ") || t("pin.has.none"),
    });
  };
  // Once: from here on its nodes belong to the loop.
  const scene = useMemo(() => <Scene d={d} />, [d]);

  return (
    <div class="pin">
      <div class="pin__stage" data-fit="">
        <div
          ref={boardRef}
          tabIndex={review ? undefined : 0}
          role="application"
          aria-label={t("pin.board")}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
        >
          <svg
            ref={svgRef}
            class="bf-grid pin-scene pin__svg"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            aria-hidden="true"
          >
            {scene}
          </svg>
        </div>
        {lost && <LostCard title={t(`pin.${lost}`)} onAgain={playAgain} />}
      </div>
      <p class="pin__line" aria-hidden="true">
        {said.line && <span key={said.line}>{t(said.line)}</span>}
      </p>
      <span class="sr-only" aria-live="polite">
        {said.heard && <span key={said.n}>{wordsOf(said.heard)}</span>}
      </span>
    </div>
  );
}
