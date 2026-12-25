import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { addMessages, useT } from "../i18n";
import type { ViewProps } from "../types/registry";
import { toast } from "../ui/Toast";
import { tick } from "./haptic";
import { markKeys } from "./keys";
import {
  type Game,
  isArrow,
  type Move,
  openAt,
  type Piece,
  spot,
  step,
  wayBy,
} from "./moves.ts";
import { Outline, PAD, Ring, viewOf } from "./Outline.tsx";
import { type Point, useBoardPointer } from "./pointer";
import { useReplay } from "./replay";
import { boardSize } from "./size";
import "./moves.css";

// A board where one piece at a time moves to an empty cell; the type gives the
// rules (`Game`) and the drawings. Drag a piece to a cell it can reach, or tap
// it: with one way it goes at once, with more the cells it can reach are
// marked. The moves are handed in as [from, to] once they solve the board.

addMessages({
  en: {
    "moves.cell": "Row {row}, column {col}",
    "moves.picked": "picked up",
    "moves.way": "it can go here",
  },
  vi: {
    "moves.cell": "Hàng {row}, cột {col}",
    "moves.picked": "đang nhấc",
    "moves.way": "tới được ô này",
  },
});

/** One move of admin's solution, played back (ms). */
const SOLUTION_MS = 800;
/** A lost position is told once the piece has landed (ms). */
const LANDED_MS = 380;

/** A piece on its way: from where (off its cell, in cells), and a count that
 * starts the animation again; `hop`: over another piece, so higher half way. */
type Flight = { id: number; dx: number; dy: number; n: number; hop: boolean };
type Shot = { id: number; n: number };

type Props<M extends Move> = Pick<
  ViewProps,
  | "mode"
  | "submission"
  | "revealed"
  | "onSubmit"
  | "onCanUndo"
  | "resetKey"
  | "undoKey"
  | "hintKey"
> & {
  /** A stable reference (useMemo). */
  game: Game<M>;
  /** The board's label for screen readers, with its keys. */
  name: string;
  /** What is in a cell, in words. */
  say: (piece: Piece | undefined) => string;
  /** What an open cell has on it (0..1), under the pieces. */
  ground?: (i: number, piece: Piece | undefined) => ComponentChildren;
  draw: (piece: Piece, isLost: boolean) => ComponentChildren;
  /** The line under the board. */
  note?: (pieces: number, isLost: boolean) => string;
  /** Told when a hint had to go back. */
  back?: string;
  /** Space moves a piece with one way at once, instead of picking it up. */
  quick?: boolean;
};

export function MoveBoard<M extends Move>(props: Props<M>) {
  const { game: b, mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const t = useT();
  const review = mode === "review";
  const [moves, setMoves] = useState<readonly M[]>(() =>
    review ? b.review(submission) : [],
  );
  const movesRef = useRef(moves);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [shake, setShake] = useState(false);
  // How many moves there were when the position was found lost; it stays lost
  // until one of them is taken back.
  const [lostAt, setLostAt] = useState(Number.POSITIVE_INFINITY);
  const [flight, setFlight] = useState<Flight | null>(null);
  // Whether the last move was one on, so that what it took off fades out.
  const [eaten, setEaten] = useState(false);
  const [nudged, setNudged] = useState<Shot | null>(null);
  const [hinted, setHinted] = useState<Shot | null>(null);
  const count = useRef(0);
  // The cell the keys are on, and the cell of the piece picked up, or -1.
  const [at, setAt] = useState(() => b.pieces([])[0]?.at ?? 0);
  const [picked, setPicked] = useState(-1);
  const pickedRef = useRef(-1);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // The piece under the finger: where it was taken hold of, and how far it is
  // off its cell now.
  const grip = useRef<{ i: number; from: Point; was: boolean } | null>(null);
  const off = useRef<Point>({ x: 0, y: 0 });
  const drag = useRef<SVGGElement>(null);
  const [held, setHeld] = useState(-1);
  const over = useRef<M | null>(null);
  const [overCell, setOverCell] = useState(-1);
  const [left, play] = useReplay(SOLUTION_MS, revealed ? moves.length : 0);

  const waysFrom = (i: number) =>
    b.ways(movesRef.current).filter((m) => m.from === i);
  const isHop = (m: M) => {
    const [p, q] = [spot(b, m.from), spot(b, m.to)];
    return Math.abs(q.x - p.x) + Math.abs(q.y - p.y) > 1;
  };
  const ended = () => review || solvedRef.current;
  const pick = (i: number) => {
    pickedRef.current = i;
    setPicked(i);
  };
  const aim = (j: M | null) => {
    over.current = j;
    setOverCell(j?.to ?? -1);
  };
  const drop = () => {
    grip.current = null;
    off.current = { x: 0, y: 0 };
    if (drag.current) drag.current.style.transform = "";
    setHeld(-1);
    aim(null);
  };
  const focus = (i: number) => {
    setAt(i);
    rootRef.current
      ?.querySelector<SVGElement>(`[data-cell="${i}"]`)
      ?.focus({ preventScroll: true });
  };
  /** The keys go on from cell `i`; the focus follows if it is on the board. */
  const follow = (i: number) => {
    if (rootRef.current?.contains(document.activeElement)) focus(i);
    else setAt(i);
  };

  const show = (next: readonly M[]) => {
    movesRef.current = next;
    setMoves(next);
    pick(-1);
    setNudged(null);
    setHinted(null);
    setEaten(false);
    setFlight(null);
    setLostAt((n) => (next.length < n ? Number.POSITIVE_INFINITY : n));
  };

  /** One move on; a piece let go of over its cell flies on from there. */
  const go = (j: M, from: Point = { x: 0, y: 0 }) => {
    const mover = b.pieces(movesRef.current).find((p) => p.at === j.from);
    if (!mover) return;
    const n = ++count.current;
    const [p, q] = [spot(b, j.from), spot(b, j.to)];
    const next = [...movesRef.current, j];
    show(next);
    setFlight({
      id: mover.id,
      dx: p.x + from.x - q.x,
      dy: p.y + from.y - q.y,
      n,
      hop: isHop(j),
    });
    setEaten(true);
    follow(j.to);
    if (!b.solved(next)) return;
    if (onSubmit({ moves: next.map((m) => [m.from, m.to]) }).ok) {
      solvedRef.current = true;
      setSolved(true);
    } else setShake(true);
  };

  /** Back to an earlier position; the last piece moved flies home. */
  const goBack = (next: readonly M[]) => {
    const j = movesRef.current[next.length];
    const mover = b.pieces(next).find((p) => p.at === j?.from);
    show(next);
    if (!j || !mover) return;
    const [p, q] = [spot(b, j.from), spot(b, j.to)];
    const n = ++count.current;
    setFlight({ id: mover.id, dx: q.x - p.x, dy: q.y - p.y, n, hop: isHop(j) });
    follow(j.from);
  };
  const undo = () => {
    if (!ended() && movesRef.current.length > 0)
      goBack(movesRef.current.slice(0, -1));
  };

  const nudge = (i: number) => {
    const p = b.pieces(movesRef.current).find((q) => q.at === i);
    if (!p) return;
    setFlight(null);
    setNudged({ id: p.id, n: ++count.current });
  };

  /** A piece dropped on nothing glides back to its cell `i`. */
  const goHome = (i: number, { x, y }: Point) => {
    pick(-1);
    const p = b.pieces(movesRef.current).find((q) => q.at === i);
    if (p)
      setFlight({ id: p.id, dx: x, dy: y, n: ++count.current, hop: false });
  };

  // Review shows the end with no input; admin's solution plays the moves, over
  // and over. After the player's own last move the board is there already.
  useEffect(() => {
    if (!review || solvedRef.current) return;
    drop();
    const past = b.review(submission);
    show(past);
    if (revealed) play(past.length);
  }, [review, b, submission, revealed]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    drop();
    play(0);
    solvedRef.current = false;
    setSolved(false);
    setShake(false);
    show([]);
    setAt(b.pieces([])[0]?.at ?? 0);
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    drop();
    undo();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (ended()) return;
    drop();
    const hint = b.hint(movesRef.current);
    if (hint.kind === "back") {
      goBack(hint.moves);
      if (props.back) toast(props.back);
      return;
    }
    const j = hint.moves[movesRef.current.length];
    if (!j) return;
    go(j);
    setHinted({ id: j.to, n: count.current });
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && moves.length > 0);
  }, [moves, review, solved, onCanUndo]);

  useEffect(() => {
    const { isLost } = b;
    if (review || moves.length === 0 || !isLost) return;
    const timer = setTimeout(() => {
      if (isLost(moves)) setLostAt((n) => Math.min(n, moves.length));
    }, LANDED_MS);
    return () => clearTimeout(timer);
  }, [review, b, moves]);

  /** The held piece follows the finger; the cell under it lights. */
  const track = (p: Point) => {
    const g = grip.current;
    if (!g) return;
    off.current = { x: p.x - g.from.x, y: p.y - g.from.y };
    if (drag.current)
      drag.current.style.transform = `translate(${off.current.x}px, ${off.current.y}px)`;
    const i = openAt(b, Math.floor(p.x), Math.floor(p.y));
    const ways = waysFrom(g.i);
    const j = ways.find((w) => w.to === i) ?? null;
    if (j !== over.current) aim(j);
  };

  useBoardPointer(rootRef, {
    cols: b.w,
    rows: b.h,
    pad: PAD,
    enabled: !review,
    onDown: (c, kind, p) => {
      drop();
      if (ended()) return;
      // The last flight or nudge is over: it must not start again on release.
      setFlight(null);
      setNudged(null);
      const i = openAt(b, c.x, c.y);
      if (i < 0) {
        pick(-1);
        return;
      }
      focus(i);
      if (b.pieces(movesRef.current).some((q) => q.at === i)) {
        grip.current = { i, from: p, was: pickedRef.current === i };
        setHeld(i);
        pick(waysFrom(i).length > 0 ? i : -1);
        return;
      }
      const j = waysFrom(pickedRef.current).find((w) => w.to === i);
      if (!j) {
        pick(-1);
        return;
      }
      tick(kind);
      go(j);
    },
    onEnter: (_c, _kind, p) => track(p),
    onTrack: track,
    onUp: (tap) => {
      const g = grip.current;
      if (!g) return;
      const j = over.current;
      const from = off.current;
      const ways = waysFrom(g.i);
      drop();
      if (j) go(j, from);
      else if (!tap) goHome(g.i, from);
      else if (ways.length === 0) nudge(g.i);
      else if (ways.length === 1 && ways[0]) go(ways[0]);
      else if (g.was) pick(-1);
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    markKeys(rootRef.current, e.key);
    const from = pickedRef.current;
    if (isArrow(e.key)) {
      e.preventDefault();
      if (ended()) return;
      if (from < 0) focus(step(b, at, e.key));
      else if (!e.repeat) {
        const j = wayBy(b, waysFrom(from), e.key);
        if (j) go(j);
        else nudge(from);
      }
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (ended() || e.repeat) return;
      const ways = waysFrom(at);
      if (from >= 0) pick(-1);
      else if (props.quick && ways.length === 1 && ways[0]) go(ways[0]);
      else if (ways.length > 0) pick(at);
      else nudge(at);
    } else if (e.key === "Escape" && from >= 0) {
      e.preventDefault();
      pick(-1);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      drop();
      undo();
    }
  };

  const shown = moves.slice(0, Math.max(0, moves.length - left));
  const pieces = b.pieces(shown);
  const on = new Map(pieces.map((p) => [p.at, p]));
  const isLost = !review && moves.length >= lostAt;
  const marks = review ? [] : waysFrom(picked);

  // Admin's solution: the move just shown flies like the player's own.
  let fly = flight;
  const last = shown[shown.length - 1];
  const before = last ? b.pieces(shown.slice(0, -1)) : [];
  if (review && revealed) {
    fly = null;
    if (last) {
      const [p, q] = [spot(b, last.from), spot(b, last.to)];
      const id = before.find((x) => x.at === last.from)?.id ?? -1;
      const n = shown.length;
      fly = { id, dx: p.x - q.x, dy: p.y - q.y, n, hop: isHop(last) };
    }
  }
  // What the last move took off fades once the piece has landed.
  const gone =
    eaten || (review && revealed)
      ? before.filter((p) => !pieces.some((q) => q.id === p.id))
      : [];
  // The piece held, and the one on its way, are drawn over the others.
  const top = pieces.find((p) => (held < 0 ? p.id === fly?.id : p.at === held));
  const drawn = pieces.filter((p) => p !== top);
  if (top) drawn.push(top);

  const label = (i: number) => {
    const { x, y } = spot(b, i);
    const parts = [
      t("moves.cell", { row: String(y + 1), col: String(x + 1) }),
      props.say(on.get(i)),
    ];
    if (i === picked) parts.push(t("moves.picked"));
    if (marks.some((j) => j.to === i)) parts.push(t("moves.way"));
    return parts.join(", ");
  };

  const { cell } = boardSize(b.w, b.h, Number.POSITIVE_INFINITY);
  return (
    <div
      class={shake ? "mv anim-shake" : "mv"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <svg
        ref={rootRef}
        class="bf-grid mv-board"
        viewBox={viewOf(b)}
        style={{ maxWidth: `${Math.round((b.w + 2 * PAD) * cell)}px` }}
        role="application"
        aria-label={props.name}
        data-state={review ? "review" : "play"}
        onKeyDown={review ? undefined : onKeyDown}
        onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
      >
        <Outline b={b} draw={(i) => props.ground?.(i, on.get(i))} />
        {b.open.map((open, i) => {
          if (!open) return null;
          const { x, y } = spot(b, i);
          const mark = marks.some((j) => j.to === i);
          return (
            <g
              key={i}
              class={[
                "mv-cell",
                mark && "is-way",
                i === overCell && "is-over",
                on.has(i) && "is-piece",
              ]
                .filter(Boolean)
                .join(" ")}
              {...(review
                ? {}
                : {
                    role: "button",
                    tabindex: i === at ? 0 : -1,
                    "data-cell": i,
                    "aria-label": label(i),
                    onFocus: () => setAt(i),
                  })}
            >
              {mark && <Ring b={b} i={i} />}
              <rect
                class="mv-cell__focus"
                x={x + 0.05}
                y={y + 0.05}
                width={0.9}
                height={0.9}
                rx={0.2}
              />
            </g>
          );
        })}
        {hinted && last?.to === hinted.id && (
          <circle
            key={hinted.n}
            class="mv-hint"
            cx={spot(b, hinted.id).x + 0.5}
            cy={spot(b, hinted.id).y + 0.5}
            r={0.43}
          />
        )}
        {gone.map((p) => {
          const { x, y } = spot(b, p.at);
          return (
            <g key={`g${p.id}`} transform={`translate(${x} ${y})`}>
              <g class="mv-gone">{props.draw(p, false)}</g>
            </g>
          );
        })}
        {drawn.map((p) => {
          const { x, y } = spot(b, p.at);
          const isFlying = p.id === fly?.id && p.at !== held;
          const isNudged = p.id === nudged?.id;
          return (
            <g key={p.id} class="mv-at" transform={`translate(${x} ${y})`}>
              <g ref={p.at === held ? drag : undefined}>
                <g
                  key={
                    isFlying ? `f${fly?.n}` : isNudged ? `n${nudged?.n}` : ""
                  }
                  class={
                    isFlying
                      ? `mv-fly${fly?.hop ? " is-hop" : ""}`
                      : isNudged
                        ? "mv-nudge"
                        : undefined
                  }
                  style={
                    isFlying
                      ? { "--dx": `${fly?.dx}px`, "--dy": `${fly?.dy}px` }
                      : undefined
                  }
                >
                  <g class="mv-hop">
                    <g
                      class={
                        p.at === held || p.at === picked
                          ? "mv-lift is-up"
                          : "mv-lift"
                      }
                    >
                      {props.draw(p, isLost)}
                    </g>
                  </g>
                </g>
              </g>
            </g>
          );
        })}
      </svg>
      {props.note && (
        <p class="mv__note" data-lost={isLost ? "" : undefined} role="status">
          {props.note(pieces.length, isLost)}
        </p>
      )}
    </div>
  );
}
