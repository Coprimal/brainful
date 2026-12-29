import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { tick } from "../../board/haptic";
import { type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { BOARD_MAX, CELL_MAX, GRID_PAD } from "../../board/size";
import { WithGoal } from "../../board/WithGoal";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  AIR,
  after,
  BAR,
  barOf,
  COL,
  canMove,
  discsOn,
  type HanoiData,
  heightOf,
  isSettled,
  isSolved,
  MAX_MOVES,
  type Move,
  nextHint,
  PEGS,
  type Pt,
  pegAt,
  pegX,
  placeOf,
  reviewMoves,
  type State,
  shortest,
  stateAfter,
  topOf,
  W,
} from "./logic.ts";
import { Disc, Outlined, Pegs, Picture, Tick } from "./Shapes.tsx";
import "./view.css";

// The hanoi board: a tap on a peg moves its top disc at once when it has one
// place to go to; with two it hangs in the air, both are marked, and a tap on a
// peg puts it there. Or the disc is dragged across, high over the pegs. A peg's
// whole column is the target. The moves are handed in as [from, to].

addMessages({
  en: {
    "hanoi.board":
      "Tower of Hanoi board. 1 to 3, or arrow keys and Space, pick a peg. Its top disc moves at once when it has one place to go to; with two, pick the peg to put it on. Escape puts it back, Backspace takes the last move back.",
    "hanoi.peg": "peg {peg}: {discs}",
    "hanoi.none": "empty",
    "hanoi.lifted": "Disc {disc} is lifted.",
    "hanoi.refused": "Disc {disc} can't lie on a smaller disc.",
    "hanoi.moves": "Moves: {n}",
    "hanoi.fewest": "Fewest possible: {n}",
    "hanoi.full":
      "That is as many moves as fit. Take some back, or start over.",
    "hanoi.back": "Too many moves by now, so the hint went back to the start.",
  },
  vi: {
    "hanoi.board":
      "Bàn Tháp Hà Nội. Phím 1 đến 3, hoặc mũi tên và phím cách, để chọn cọc. Đĩa trên cùng chuyển ngay nếu chỉ có một chỗ đặt được; nếu có hai thì chọn cọc để đặt. Escape để đặt lại, Backspace để lùi lại một nước.",
    "hanoi.peg": "cọc {peg}: {discs}",
    "hanoi.none": "trống",
    "hanoi.lifted": "Đang nhấc đĩa {disc}.",
    "hanoi.refused": "Đĩa {disc} không được nằm trên đĩa nhỏ hơn.",
    "hanoi.moves": "Số nước: {n}",
    "hanoi.fewest": "Ít nhất có thể: {n}",
    "hanoi.full": "Đã hết số nước cho phép. Hãy lùi lại vài nước hoặc làm lại.",
    "hanoi.back": "Đã đi quá nhiều nước, nên gợi ý quay về lúc đầu.",
  },
});

/** One move of admin's solution, played back (ms). */
const SOLUTION_MS = 950;
/** The width of the goal's picture, in px. */
const GOAL_W = 132;
/** A press that moves less than this (in units) is a tap. */
const TAP = 0.18;

/** The peg pressed; `was`: its disc hung in the air already. */
type Press = {
  peg: number;
  from: Point;
  was: boolean;
  moved: boolean;
};
/** A disc in the hand: its middle, and the peg it is over. */
type Drag = { x: number; over: number | null };
/** A disc on its way, up, across and down in one go, seen from where it lands:
 * how far off it is (dx, dy) and how far up the air is. The three legs overlap,
 * so it never stands still between them (ms). `caught`: picked up on its way,
 * so it goes to the air over its peg and hangs there. */
type Flight = {
  disc: number;
  n: number;
  dx: number;
  dy: number;
  up: number;
  rise: number;
  across: number;
  caught?: boolean;
};
/** Up from the bar, and across to the next peg. */
const RISE_MS = 150;
const ACROSS_MS = 230;

/** A disc that may not go where it was put; `dx`: how far off that peg is. */
type Refusal = { disc: number; n: number; dx: number; up?: undefined };
/** What each disc did last, by disc. It stays when it is over, so that nothing
 * is drawn anew; `n` starts the next one. */
type Acts = Readonly<Record<number, Flight | Refusal>>;

const PEG = Array.from({ length: PEGS }, (_, i) => i);

/** The way from p to q, on a board of this many discs. */
function wayOf(p: Pt, q: Pt, discs: number) {
  const cols = Math.abs(p.x - q.x) / COL;
  const high = Math.max(0, p.y - AIR) / (barOf(discs) - AIR);
  return {
    dx: p.x - q.x,
    dy: p.y - q.y,
    up: AIR - q.y,
    rise: Math.round(RISE_MS * Math.min(high, 1)),
    across: Math.round(ACROSS_MS * (0.75 + cols / 4)),
  };
}

/** The disc that differs, on its way from `at` (where it stood by default). */
function flightOf(from: State, to: State, n: number, at?: Pt): Flight | null {
  const disc = [...from].findIndex((c, k) => c !== to[k]);
  if (disc < 0) return null;
  const way = wayOf(at ?? placeOf(from, disc), placeOf(to, disc), from.length);
  return { disc, n, ...way };
}

/** The flights of admin's solution so far: each disc's last one. */
function flightsOf(start: State, moves: readonly Move[]): Acts {
  const out: Record<number, Flight> = {};
  let s = start;
  moves.forEach((m, i) => {
    const next = after(s, m);
    const flight = flightOf(s, next, i + 1);
    if (flight) out[flight.disc] = flight;
    s = next;
  });
  return out;
}

export default function HanoiView(props: ViewProps) {
  const { level, mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const d = level.data as HanoiData;
  const n = d.start.length;
  const t = useT();
  const review = mode === "review";
  const [moves, setMoves] = useState<readonly Move[]>(() =>
    review ? reviewMoves(d, submission) : [],
  );
  const movesRef = useRef(moves);
  // The peg whose top disc hangs in the air, or -1.
  const [lifted, setLifted] = useState(-1);
  const liftedRef = useRef(-1);
  const press = useRef<Press | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  // The peg the keys are on.
  const [cursor, setCursor] = useState(-1);
  const [acts, setActs] = useState<Acts>({});
  // The disc just refused, or -1.
  const [refused, setRefused] = useState(-1);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const count = useRef(0);
  const boardRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const [left, play] = useReplay(SOLUTION_MS, revealed ? moves.length : 0);

  const now = () => stateAfter(d.start, movesRef.current);
  const ended = () => review || solvedRef.current;
  const may = (m: Move) =>
    movesRef.current.length < MAX_MOVES && canMove(now(), m);
  const waysFrom = (peg: number) => PEG.filter((p) => may([peg, p]));

  const lift = (peg: number) => {
    liftedRef.current = peg;
    setLifted(peg);
    if (peg < 0) return;
    setRefused(-1);
    // It rises from where it is, lying or still on its way; the others go on.
    const disc = topOf(now(), peg);
    const [at, rest] = [whereIs(disc), placeOf(now(), disc)];
    if (at && acts[disc] && Math.hypot(at.x - rest.x, at.y - rest.y) > 0.03) {
      const way = wayOf(at, { x: rest.x, y: AIR }, n);
      const caught = { disc, n: ++count.current, ...way, caught: true };
      setActs((a) => ({ ...a, [disc]: caught }));
    } else setActs(({ [disc]: _, ...others }) => others);
  };
  const letGo = () => {
    press.current = null;
    dragRef.current = null;
    setDrag(null);
  };
  /** Ends whatever hangs in the air and shows these moves. */
  const show = (next: readonly Move[]) => {
    letGo();
    lift(-1);
    setRefused(-1);
    movesRef.current = next;
    setMoves(next);
  };
  const submit = (next: readonly Move[]) => {
    if (!isSolved(d, next) || !onSubmit({ moves: next }).ok) return;
    solvedRef.current = true;
    setSolved(true);
  };
  /** Where a disc is on the screen now, also half way through a move. */
  const whereIs = (disc: number): Pt | undefined => {
    const svg = rootRef.current;
    const box = svg?.getBoundingClientRect();
    const at = svg
      ?.querySelector(`[data-disc="${disc}"] rect`)
      ?.getBoundingClientRect();
    if (!box?.width || !at) return undefined;
    const scale = (W + 2 * GRID_PAD) / box.width;
    return {
      x: (at.left + at.width / 2 - box.left) * scale - GRID_PAD,
      y: (at.top + at.height / 2 - box.top) * scale - GRID_PAD,
    };
  };
  /** Shows these moves, one more or less than now: the disc flies there. */
  const fly = (next: readonly Move[]) => {
    const [from, to] = [now(), stateAfter(d.start, next)];
    const disc = [...from].findIndex((c, k) => c !== to[k]);
    const at = whereIs(disc);
    show(next);
    const flight = flightOf(from, to, ++count.current, at);
    if (flight) setActs((a) => ({ ...a, [disc]: flight }));
  };
  const go = (m: Move) => {
    const next = [...movesRef.current, m];
    fly(next);
    submit(next);
  };
  const refuse = (disc: number, dx: number) => {
    lift(-1);
    setRefused(disc);
    const no = { disc, n: ++count.current, dx };
    setActs((a) => ({ ...a, [disc]: no }));
    if (movesRef.current.length >= MAX_MOVES) toast(t("hanoi.full"));
  };
  /** The lifted disc, hanging at `x`, goes on `to`, or shakes and goes back. */
  const put = (to: number, x?: number) => {
    const from = liftedRef.current;
    if (to === from) lift(-1);
    else if (may([from, to])) go([from, to]);
    else refuse(topOf(now(), from), pegX(to) - (x ?? pegX(from)));
  };
  /** A tap on a peg that nothing hangs over, or its key: the disc goes at once
   * where it can, unless there are two such places. */
  const start = (peg: number) => {
    const disc = topOf(now(), peg);
    if (disc < 0) return;
    const [to, other] = waysFrom(peg);
    if (other !== undefined) lift(peg);
    else if (to === undefined) refuse(disc, 0);
    else go([peg, to]);
  };
  const act = (peg: number) => {
    if (liftedRef.current >= 0) put(peg);
    else start(peg);
  };

  // Review shows the end with no input; admin's solution plays the moves, over
  // and over. After the player's own last move the board is there already.
  useEffect(() => {
    if (!review || solvedRef.current) return;
    const past = reviewMoves(d, submission);
    show(past);
    setActs({});
    if (revealed) play(past.length);
  }, [review, d, submission, revealed]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    play(0);
    solvedRef.current = false;
    setSolved(false);
    show([]);
    setActs({});
    setCursor(-1);
  }, [resetKey]); // eslint-disable-line

  const undo = () => {
    if (ended()) return;
    if (movesRef.current.length > 0) fly(movesRef.current.slice(0, -1));
    else show([]);
  };
  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (ended()) return;
    const hint = nextHint(d, movesRef.current);
    if (hint.kind === "back") {
      show(hint.moves);
      toast(t("hanoi.back"));
      return;
    }
    fly(hint.moves);
    submit(hint.moves);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && moves.length > 0);
  }, [moves, review, solved, onCanUndo]);

  const track = (p: Point, kind: string) => {
    const at = press.current;
    if (!at || ended()) return;
    at.moved ||= Math.hypot(p.x - at.from.x, p.y - at.from.y) >= TAP;
    if (!at.moved) return;
    const x = Math.min(Math.max(pegX(at.peg) + p.x - at.from.x, 0.5), W - 0.5);
    const next = { x, over: pegAt(p, n) };
    if (dragRef.current && dragRef.current.over !== next.over) tick(kind);
    dragRef.current = next;
    setDrag(next);
  };

  useBoardPointer(rootRef, {
    cols: W,
    rows: heightOf(n),
    enabled: !review,
    onDown: (_c, kind, p) => {
      letGo();
      setCursor(-1);
      const peg = pegAt(p, n);
      if (ended() || peg === null) return;
      const from = liftedRef.current;
      if (from >= 0 && from !== peg) {
        tick(kind);
        put(peg);
        return;
      }
      if (topOf(now(), peg) < 0) return;
      const was = from === peg;
      if (!was) {
        lift(peg);
        tick(kind);
      }
      press.current = { peg, from: p, was, moved: false };
    },
    onEnter: (_c, kind, p) => track(p, kind),
    onTrack: track,
    onUp: () => {
      const at = press.current;
      const held = dragRef.current;
      letGo();
      if (!at || ended()) return;
      if (held) put(held.over ?? at.peg, held.x);
      else if (at.was) lift(-1);
      else start(at.peg);
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const used = () => {
      e.preventDefault();
      // Space belongs to whatever has the focus, so the board takes it.
      boardRef.current?.focus({ preventScroll: true });
    };
    if (e.key === "Backspace") {
      used();
      undo();
      return;
    }
    if (ended() || press.current) return;
    const digit = ["1", "2", "3"].indexOf(e.key);
    if (digit >= 0) {
      used();
      if (e.repeat) return;
      setCursor(digit);
      act(digit);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      used();
      const step = e.key === "ArrowRight" ? 1 : -1;
      setCursor((c) =>
        c < 0
          ? step > 0
            ? 0
            : PEGS - 1
          : Math.min(Math.max(c + step, 0), PEGS - 1),
      );
    } else if (e.key === " " || e.key === "Enter") {
      used();
      if (e.repeat) return;
      if (cursor < 0) setCursor(0);
      else act(cursor);
    } else if (e.key === "Escape" && liftedRef.current >= 0) {
      used();
      lift(-1);
    }
  };

  const shown = moves.slice(0, Math.max(0, moves.length - left));
  const s = stateAfter(d.start, shown);
  // Admin's solution: each move just shown flies like the player's own.
  const seen = review && revealed ? flightsOf(d.start, shown) : acts;
  const up = lifted < 0 ? -1 : topOf(s, lifted);
  // Marked only when there is something to choose.
  const marks = up < 0 ? [] : waysFrom(lifted);
  const over = drag ? drag.over : null;
  const words = (state: State) =>
    PEG.map((p) =>
      t("hanoi.peg", {
        peg: String(p + 1),
        discs:
          discsOn(state, p)
            .map((k) => k + 1)
            .join(", ") || t("hanoi.none"),
      }),
    ).join("; ");

  const [bw, bh] = [W + 2 * GRID_PAD, heightOf(n) + 2 * GRID_PAD];
  const unit = Math.min(CELL_MAX, BOARD_MAX / W);
  return (
    <WithGoal
      alt={words(d.goal)}
      width={GOAL_W}
      picture={<Picture s={d.goal} />}
    >
      <div class="hanoi" style={{ "--hanoi-w": `${Math.round(bw * unit)}px` }}>
        <div
          ref={boardRef}
          class="hanoi__board"
          tabIndex={review ? undefined : 0}
          role="application"
          aria-label={t("hanoi.board")}
          onKeyDown={onKeyDown}
        >
          <svg
            ref={rootRef}
            class="bf-grid hanoi__svg"
            viewBox={`${-GRID_PAD} ${-GRID_PAD} ${bw} ${bh}`}
            style={{ aspectRatio: `${bw} / ${bh}` }}
            data-state={review ? "review" : drag ? "drag" : "play"}
            aria-hidden="true"
          >
            {PEG.map((p) => (
              <rect
                key={p}
                class={
                  p === over || (p === cursor && !review)
                    ? "hanoi__col is-on"
                    : "hanoi__col"
                }
                x={p * COL + 0.05}
                y={0.02}
                width={COL - 0.1}
                height={barOf(n) + BAR - 0.02}
                rx={0.2}
              />
            ))}
            <Pegs n={n} />
            {!review &&
              PEG.map((p) => (
                <text
                  key={p}
                  class="hanoi__key"
                  x={pegX(p)}
                  y={barOf(n) + BAR / 2}
                >
                  {p + 1}
                </text>
              ))}
            {marks.length > 1 &&
              marks.map((p) => {
                const { x, y } = placeOf(s, up, p);
                return (
                  <g key={p} transform={`translate(${x} ${y})`}>
                    <Outlined k={up} n={n} cls="hanoi-way hanoi__way" />
                  </g>
                );
              })}
            {[...s].map((_, k) => {
              const at = placeOf(s, k);
              const isUp = k === up;
              const act = seen[k];
              const go = act?.up === undefined ? null : act;
              const no = act?.up === undefined ? act : null;
              const isTicked = !isUp && isSettled(s, d.goal, k);
              const cls = [
                "hanoi__disc",
                isUp && "is-up",
                isUp && drag && "is-held",
                // Caught and then put back, it glides down like any other.
                go && (isUp || !go.caught) && "is-flying",
                no && "is-shaken",
                k === refused && "is-refused",
                solved && "is-solved",
              ];
              return (
                <g
                  key={k}
                  data-disc={k}
                  class={cls.filter(Boolean).join(" ")}
                  style={{
                    transform: `translateX(${isUp && drag ? drag.x : at.x}px)`,
                    "--i": String(n - k),
                  }}
                >
                  <g
                    class="hanoi__drop"
                    style={{ transform: `translateY(${isUp ? AIR : at.y}px)` }}
                  >
                    <g
                      key={act?.n ?? ""}
                      class={go ? "hanoi__across" : no ? "hanoi__shake" : ""}
                      style={
                        go
                          ? {
                              "--dx": `${go.dx}px`,
                              "--dy": `${go.dy}px`,
                              "--up": `${go.up}px`,
                              "--rise": `${go.rise}ms`,
                              "--across": `${go.across}ms`,
                            }
                          : no
                            ? { "--dx": `${no.dx}px` }
                            : undefined
                      }
                    >
                      <g class={go ? "hanoi__fall" : ""}>
                        <g class={go ? "hanoi__rise" : ""}>
                          <g class="hanoi__pop">
                            <Disc k={k} n={n}>
                              {k === refused && (
                                <Outlined
                                  k={k}
                                  n={n}
                                  cls="hanoi-bad hanoi__bad"
                                />
                              )}
                              {isTicked && (
                                <g class="hanoi__tick">
                                  <Tick />
                                </g>
                              )}
                            </Disc>
                          </g>
                        </g>
                      </g>
                    </g>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
        <p class="hanoi__note" dir="auto">
          <span>{t("hanoi.moves", { n: String(shown.length) })}</span>
          <span>
            {t("hanoi.fewest", {
              n: String(shortest(d.start, d.goal).length),
            })}
          </span>
        </p>
        <span class="sr-only" aria-live="polite">
          {revealed
            ? ""
            : up >= 0
              ? t("hanoi.lifted", { disc: String(up + 1) })
              : refused >= 0
                ? t("hanoi.refused", { disc: String(refused + 1) })
                : words(s)}
        </span>
      </div>
    </WithGoal>
  );
}
