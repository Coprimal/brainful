import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { tick } from "../../board/haptic";
import { type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { boardSize } from "../../board/size";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  boardOf,
  holeAt,
  isArrow,
  isDead,
  isSolved,
  type Jump,
  jumpBy,
  movesOf,
  nextHint,
  type PegsData,
  pegsAfter,
  piecesOf,
  reviewJumps,
  spot,
  step,
  waysFrom,
} from "./logic.ts";
import { Base, PAD, Peg, Ring, viewOf } from "./Shapes.tsx";
import "./view.css";

// The pegs board. Drag a peg over its neighbor, or tap it: with one way to
// jump it goes at once, with more the holes it can reach are marked.

addMessages({
  en: {
    "pegs.board":
      "Last Peg board. Arrow keys move, Space picks a peg up, then an arrow key jumps. Backspace takes the last jump back.",
    "pegs.cell": "Row {row}, column {col}",
    "pegs.peg": "peg",
    "pegs.hole": "empty hole",
    "pegs.picked": "picked up",
    "pegs.way": "the peg can jump here",
    "pegs.left": "{n} pegs left",
    "pegs.leftOne": "Just one peg left",
    "pegs.dead": "No way to finish from here. Undo or reset.",
    "pegs.back":
      "A single peg can't be left from there, so the hint went back.",
  },
  vi: {
    "pegs.board":
      "Bàn Viên cuối cùng. Phím mũi tên để di chuyển, phím cách để nhấc một viên, rồi mũi tên để nhảy. Backspace để lùi lại một bước.",
    "pegs.cell": "Hàng {row}, cột {col}",
    "pegs.peg": "có viên",
    "pegs.hole": "lỗ trống",
    "pegs.picked": "đang nhấc",
    "pegs.way": "nhảy tới được",
    "pegs.left": "Còn {n} viên",
    "pegs.leftOne": "Chỉ còn một viên",
    "pegs.dead": "Hết đường giải rồi. Hãy hoàn tác hoặc làm lại.",
    "pegs.back": "Từ đó không thể còn một viên, nên gợi ý đã lùi lại.",
  },
});

/** One jump of admin's solution, played back (ms). */
const SOLUTION_MS = 800;
/** A lost position is told once the peg has landed (ms). */
const LANDED_MS = 380;

/** A peg on its way: from where (off its hole, in cells), and a count that
 * starts the animation again; `home`: dropped on nothing, so no hop. */
type Flight = { id: number; dx: number; dy: number; n: number; home?: boolean };
type Shot = { id: number; n: number };

export default function PegsView(props: ViewProps) {
  const { level, mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const b = useMemo(() => boardOf(level.data as PegsData), [level.data]);
  const t = useT();
  const review = mode === "review";
  const [jumps, setJumps] = useState<readonly Jump[]>(() =>
    review ? reviewJumps(b, submission) : [],
  );
  const jumpsRef = useRef(jumps);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [shake, setShake] = useState(false);
  // How many jumps there were when the position was found lost; it stays lost
  // until one of them is taken back.
  const [deadAt, setDeadAt] = useState(Number.POSITIVE_INFINITY);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [eaten, setEaten] = useState<Shot | null>(null);
  const [nudged, setNudged] = useState<Shot | null>(null);
  const [hinted, setHinted] = useState<Shot | null>(null);
  const count = useRef(0);
  // The hole the keys are on, and the hole of the peg picked up, or -1.
  const [at, setAt] = useState(() => Math.max(0, b.pegs.indexOf(true)));
  const [picked, setPicked] = useState(-1);
  const pickedRef = useRef(-1);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // The peg under the finger: where it was taken hold of, and how far it is
  // off its hole now.
  const grip = useRef<{ i: number; from: Point; was: boolean } | null>(null);
  const off = useRef<Point>({ x: 0, y: 0 });
  const drag = useRef<SVGGElement>(null);
  const [held, setHeld] = useState(-1);
  const over = useRef<Jump | null>(null);
  const [overHole, setOverHole] = useState(-1);
  const [left, play] = useReplay(SOLUTION_MS, revealed ? jumps.length : 0);

  const ended = () => review || solvedRef.current;
  const pick = (i: number) => {
    pickedRef.current = i;
    setPicked(i);
  };
  const aim = (j: Jump | null) => {
    over.current = j;
    setOverHole(j?.to ?? -1);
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
      ?.querySelector<SVGElement>(`[data-hole="${i}"]`)
      ?.focus({ preventScroll: true });
  };
  /** The keys go on from hole `i`; the focus follows if it is on the board. */
  const follow = (i: number) => {
    if (rootRef.current?.contains(document.activeElement)) focus(i);
    else setAt(i);
  };

  const show = (next: readonly Jump[]) => {
    jumpsRef.current = next;
    setJumps(next);
    pick(-1);
    setNudged(null);
    setHinted(null);
    setEaten(null);
    setFlight(null);
    setDeadAt((n) => (next.length < n ? Number.POSITIVE_INFINITY : n));
  };

  /** One jump on; a peg let go of over its hole flies on from there. */
  const go = (j: Jump, from: Point = { x: 0, y: 0 }) => {
    const was = piecesOf(b, jumpsRef.current);
    const mover = was.find((p) => p.at === j.from);
    const gone = was.find((p) => p.at === j.over);
    if (!mover || !gone) return;
    const n = ++count.current;
    const [p, q] = [spot(b, j.from), spot(b, j.to)];
    const next = [...jumpsRef.current, j];
    show(next);
    setFlight({
      id: mover.id,
      dx: p.x + from.x - q.x,
      dy: p.y + from.y - q.y,
      n,
    });
    setEaten({ id: gone.id, n });
    follow(j.to);
    if (!isSolved(b, next)) return;
    if (onSubmit({ moves: movesOf(next) }).ok) {
      solvedRef.current = true;
      setSolved(true);
    } else setShake(true);
  };

  /** Back to an earlier position; the last peg moved flies home. */
  const goBack = (next: readonly Jump[]) => {
    const j = jumpsRef.current[next.length];
    const mover = piecesOf(b, next).find((p) => p.at === j?.from);
    show(next);
    if (!j || !mover) return;
    const [p, q] = [spot(b, j.from), spot(b, j.to)];
    const n = ++count.current;
    setFlight({ id: mover.id, dx: q.x - p.x, dy: q.y - p.y, n });
    follow(j.from);
  };
  const undo = () => {
    if (!ended() && jumpsRef.current.length > 0)
      goBack(jumpsRef.current.slice(0, -1));
  };

  const nudge = (i: number) => {
    const p = piecesOf(b, jumpsRef.current).find((q) => q.at === i);
    if (!p) return;
    setFlight(null);
    setNudged({ id: p.id, n: ++count.current });
  };

  /** A peg dropped on nothing glides back to its hole `i`. */
  const goHome = (i: number, { x, y }: Point) => {
    pick(-1);
    const p = piecesOf(b, jumpsRef.current).find((q) => q.at === i);
    if (p)
      setFlight({ id: p.id, dx: x, dy: y, n: ++count.current, home: true });
  };

  // Review shows the end with no input; admin's solution plays the jumps, over
  // and over. After the player's own last jump the board is there already.
  useEffect(() => {
    if (!review || solvedRef.current) return;
    drop();
    const past = reviewJumps(b, submission);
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
    setAt(Math.max(0, b.pegs.indexOf(true)));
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
    const hint = nextHint(b, jumpsRef.current);
    if (hint.kind === "back") {
      goBack(hint.jumps);
      toast(t("pegs.back"));
      return;
    }
    const j = hint.jumps[jumpsRef.current.length];
    if (!j) return;
    go(j);
    setHinted({ id: j.to, n: count.current });
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && jumps.length > 0);
  }, [jumps, review, solved, onCanUndo]);

  useEffect(() => {
    if (review || jumps.length === 0) return;
    const timer = setTimeout(() => {
      if (isDead(b, jumps)) setDeadAt((n) => Math.min(n, jumps.length));
    }, LANDED_MS);
    return () => clearTimeout(timer);
  }, [review, b, jumps]);

  /** The held peg follows the finger; the hole under it lights. */
  const track = (p: Point) => {
    const g = grip.current;
    if (!g) return;
    off.current = { x: p.x - g.from.x, y: p.y - g.from.y };
    if (drag.current)
      drag.current.style.transform = `translate(${off.current.x}px, ${off.current.y}px)`;
    const i = holeAt(b, Math.floor(p.x), Math.floor(p.y));
    const ways = waysFrom(b, pegsAfter(b, jumpsRef.current), g.i);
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
      const i = holeAt(b, c.x, c.y);
      if (i < 0) {
        pick(-1);
        return;
      }
      focus(i);
      const pegs = pegsAfter(b, jumpsRef.current);
      if (pegs[i]) {
        grip.current = { i, from: p, was: pickedRef.current === i };
        setHeld(i);
        pick(waysFrom(b, pegs, i).length > 0 ? i : -1);
        return;
      }
      const j = waysFrom(b, pegs, pickedRef.current).find((w) => w.to === i);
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
      const ways = waysFrom(b, pegsAfter(b, jumpsRef.current), g.i);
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
    rootRef.current?.setAttribute("data-kbd", "");
    const pegs = pegsAfter(b, jumpsRef.current);
    const from = pickedRef.current;
    if (isArrow(e.key)) {
      e.preventDefault();
      if (ended()) return;
      if (from < 0) focus(step(b, at, e.key));
      else if (!e.repeat) {
        const j = jumpBy(b, pegs, from, e.key);
        if (j) go(j);
        else nudge(from);
      }
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (ended() || e.repeat) return;
      if (from >= 0) pick(-1);
      else if (waysFrom(b, pegs, at).length > 0) pick(at);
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

  const shown = jumps.slice(0, Math.max(0, jumps.length - left));
  const pegs = pegsAfter(b, shown);
  const pieces = piecesOf(b, shown);
  const dead = !review && jumps.length >= deadAt;
  const marks = review ? [] : waysFrom(b, pegs, picked);

  // Admin's solution: the jump just shown flies like the player's own.
  let fly = flight;
  let eat = eaten;
  const last = shown[shown.length - 1];
  if (review && revealed) {
    fly = null;
    eat = null;
    if (last) {
      const before = piecesOf(b, shown.slice(0, -1));
      const [p, q] = [spot(b, last.from), spot(b, last.to)];
      const n = shown.length;
      fly = {
        id: before.find((x) => x.at === last.from)?.id ?? -1,
        dx: p.x - q.x,
        dy: p.y - q.y,
        n,
      };
      eat = { id: before.find((x) => x.at === last.over)?.id ?? -1, n };
    }
  }
  // The peg held, and the one on its way, are drawn over the others.
  const top = pieces.find((p) => (held < 0 ? p.id === fly?.id : p.at === held));
  const drawn = pieces.filter((p) => p !== top);
  if (top) drawn.push(top);

  const rest = pieces.length;
  let text = t("pegs.left", { n: String(rest) });
  if (rest === 1) text = t("pegs.leftOne");
  if (dead) text = t("pegs.dead");

  const label = (i: number) => {
    const { x, y } = spot(b, i);
    const parts = [
      t("pegs.cell", { row: String(y + 1), col: String(x + 1) }),
      t(pegs[i] ? "pegs.peg" : "pegs.hole"),
    ];
    if (i === picked) parts.push(t("pegs.picked"));
    if (marks.some((j) => j.to === i)) parts.push(t("pegs.way"));
    return parts.join(", ");
  };

  const { cell } = boardSize(b.w, b.h, Number.POSITIVE_INFINITY);
  return (
    <div
      class={shake ? "pegs anim-shake" : "pegs"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <svg
        ref={rootRef}
        class="bf-grid pegs-board"
        viewBox={viewOf(b)}
        style={{ maxWidth: `${Math.round((b.w + 2 * PAD) * cell)}px` }}
        role="application"
        aria-label={t("pegs.board")}
        data-state={review ? "review" : "play"}
        onKeyDown={review ? undefined : onKeyDown}
        onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
      >
        <Base b={b} />
        {b.open.map((open, i) => {
          if (!open) return null;
          const { x, y } = spot(b, i);
          const mark = marks.some((j) => j.to === i);
          return (
            <g
              key={i}
              class={[
                "pegs-cell",
                mark && "is-way",
                i === overHole && "is-over",
                pegs[i] && "is-peg",
              ]
                .filter(Boolean)
                .join(" ")}
              {...(review
                ? {}
                : {
                    role: "button",
                    tabindex: i === at ? 0 : -1,
                    "data-hole": i,
                    "aria-label": label(i),
                    onFocus: () => setAt(i),
                  })}
            >
              {mark && <Ring b={b} i={i} />}
              <rect
                class="pegs-cell__focus"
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
            class="pegs-hint"
            cx={spot(b, hinted.id).x + 0.5}
            cy={spot(b, hinted.id).y + 0.5}
            r={0.43}
          />
        )}
        {eat && last && (
          <g
            key={`eaten${eat.n}`}
            transform={`translate(${spot(b, last.over).x} ${spot(b, last.over).y})`}
          >
            <Peg class="is-eaten" />
          </g>
        )}
        {drawn.map((p) => {
          const { x, y } = spot(b, p.at);
          const isFlying = p.id === fly?.id && p.at !== held;
          const isNudged = p.id === nudged?.id;
          return (
            <g key={p.id} class="pegs-at" transform={`translate(${x} ${y})`}>
              <g ref={p.at === held ? drag : undefined}>
                <g
                  key={
                    isFlying ? `f${fly?.n}` : isNudged ? `n${nudged?.n}` : ""
                  }
                  class={
                    isFlying
                      ? `pegs-fly${fly?.home ? "" : " is-jump"}`
                      : isNudged
                        ? "pegs-nudge"
                        : undefined
                  }
                  style={
                    isFlying
                      ? { "--dx": `${fly?.dx}px`, "--dy": `${fly?.dy}px` }
                      : undefined
                  }
                >
                  <g
                    class={
                      p.at === held || p.at === picked
                        ? "pegs-lift is-up"
                        : "pegs-lift"
                    }
                  >
                    <Peg class={dead ? "is-dead" : undefined} />
                  </g>
                </g>
              </g>
            </g>
          );
        })}
      </svg>
      <p class="pegs__note" data-dead={dead ? "" : undefined} role="status">
        {text}
      </p>
    </div>
  );
}
