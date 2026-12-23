import type { RefObject } from "preact";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { parseBoard } from "../../../core/types/jump-sim.ts";
import { tick } from "../../board/haptic";
import { spot } from "../../board/moves.ts";
import { Outline, PAD, viewOf } from "../../board/Outline";
import { type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { BOARD_MAX } from "../../board/size";
import { DELTA, dirOfKey } from "../../board/steps";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  aimOf,
  type Board,
  cellOf,
  cellsOf,
  type Dir,
  isDead,
  isGoal,
  leap,
  nextHint,
  reviewMoves,
  walkOf,
  waysFrom,
  whereOf,
} from "./logic.ts";
import { Cell, Piece, Way } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "jump.board":
      "Leaps board. Arrow keys or W, A, S, D leap that way; Backspace takes the last leap back.",
    "jump.here": "Row {row}, column {col}. Leap length here: {n}.",
    "jump.goal": "You are on the flag",
    "jump.way": "Leap to row {row}, column {col}",
    "jump.dead": "No way to finish from here. Undo or reset.",
    "jump.back": "The flag can't be reached from there, so the hint went back.",
  },
  vi: {
    "jump.board":
      "Bàn Bước nhảy. Phím mũi tên hoặc W, A, S, D để nhảy về hướng đó; Backspace để lùi lại một bước.",
    "jump.here": "Hàng {row}, cột {col}. Độ dài cú nhảy từ đây: {n}.",
    "jump.goal": "Bạn đã tới lá cờ",
    "jump.way": "Nhảy tới hàng {row}, cột {col}",
    "jump.dead": "Hết đường giải rồi. Hãy hoàn tác hoặc làm lại.",
    "jump.back": "Từ đó không tới được lá cờ, nên gợi ý đã lùi lại.",
  },
});

/** One leap of admin's solution, played back (ms). */
const SOLUTION_MS = 800;
/** A dead cell is told once the piece has landed (ms). */
const LANDED_MS = 380;
/** A cell (px): larger than other boards', for the numbers to tap. */
const CELL_PX = 72;

/** The finger: where it went down, where the piece it holds stood, and whether
 * it has left that cell: let go there again, the piece stays. */
type Grip = { from: Point; at: Point | null; kind: string; out: boolean };

export default function JumpView(props: ViewProps) {
  const board = useMemo(() => parseBoard(props.level.data), [props.level.data]);
  return board ? <JumpBoard {...props} board={board} /> : null;
}

function JumpBoard(props: ViewProps & { board: Board }) {
  const {
    board: b,
    mode,
    onSubmit,
    resetKey,
    undoKey,
    onCanUndo,
    hintKey,
  } = props;
  const t = useT();
  const review = mode === "review";
  const cells = useMemo(() => cellsOf(b), [b]);
  const [moves, setMoves] = useState(() =>
    review ? reviewMoves(b, props.submission) : "",
  );
  const movesRef = useRef(moves);
  const [shake, setShake] = useState(false);
  // The play a hint left behind: its cell is lit until the next leap.
  const [hinted, setHinted] = useState<string | null>(null);
  // A leap that can't be made: the piece gives a little that way.
  const [nudge, setNudge] = useState<{ dir: Dir; n: number } | null>(null);
  const [told, setTold] = useState(false);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const piece = useRef<SVGGElement>(null);
  const grip = useRef<Grip | null>(null);
  const [held, setHeld] = useState(false);
  const aim = useRef<ReturnType<typeof aimOf>>(null);
  const [over, setOver] = useState(-1);
  const [left, play] = useReplay(
    SOLUTION_MS,
    props.revealed ? moves.length : 0,
  );

  const walk = useMemo(
    () => walkOf(b, moves.slice(0, Math.max(0, moves.length - left))),
    [b, moves, left],
  );
  const at = walk.at(-1) ?? b.start;
  const ways = review ? [] : waysFrom(b, at);
  const dead = !review && isDead(b, at);

  const here = () => whereOf(b, movesRef.current);
  const ended = () => review || isGoal(b, here());
  const show = (next: string) => {
    movesRef.current = next;
    setMoves(next);
    setHinted(null);
    setNudge(null);
  };
  const point = (a: ReturnType<typeof aimOf>) => {
    aim.current = a;
    setOver(a?.to ?? -1);
  };
  const place = (p: Point) => {
    if (piece.current)
      piece.current.style.transform = `translate(${p.x}px, ${p.y}px)`;
  };
  // Not held: on its cell, gliding there from wherever it was.
  useLayoutEffect(() => {
    if (!held) place(spot(b, at));
  }, [b, at, held]);

  const drop = () => {
    grip.current = null;
    setHeld(false);
    point(null);
  };

  const go = (dir: Dir) => {
    if (ended()) return;
    const next = leap(b, movesRef.current, dir);
    if (next === null) {
      setNudge((was) => ({ dir, n: (was?.n ?? 0) + 1 }));
      return;
    }
    show(next);
    if (isGoal(b, whereOf(b, next)) && !onSubmit({ moves: next }).ok)
      setShake(true);
  };
  const undo = () => {
    if (!ended() && movesRef.current !== "")
      show(movesRef.current.slice(0, -1));
  };

  // Review shows the solved board with no input; admin's solution plays the
  // leaps from the start, over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewMoves(b, props.submission);
    drop();
    show(past);
    play(props.revealed ? past.length : 0);
  }, [review, b, props.submission, props.revealed]); // eslint-disable-line

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    drop();
    play(0);
    show("");
    setShake(false);
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    drop();
    undo();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (ended()) return;
    drop();
    const hint = nextHint(b, movesRef.current);
    if (hint.kind === "back") {
      show(hint.moves);
      toast(t("jump.back"));
      return;
    }
    const dir = hint.moves.at(-1) as Dir;
    go(dir);
    if (!ended()) setHinted(movesRef.current);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && moves !== "" && !isGoal(b, whereOf(b, moves)));
  }, [b, moves, review, onCanUndo]);

  // Told once the piece has landed; the next leap from there is dead too.
  useEffect(() => {
    if (!dead) {
      setTold(false);
      return;
    }
    const timer = setTimeout(() => setTold(true), LANDED_MS);
    return () => clearTimeout(timer);
  }, [dead]);

  /** The held piece follows the finger; the cell it would leap to lights. */
  const track = (p: Point) => {
    const g = grip.current;
    if (!g) return;
    if (g.at) place({ x: g.at.x + p.x - g.from.x, y: g.at.y + p.y - g.from.y });
    const home = cellOf(b, p) === here();
    if (!home) g.out = true;
    point(g.at && g.out && home ? null : aimOf(b, here(), g.from, p));
  };

  useBoardPointer(rootRef, {
    cols: b.w,
    rows: b.h,
    pad: PAD,
    enabled: !review,
    onDown: (c, kind, p) => {
      rootRef.current?.setAttribute("data-kbd", "off");
      drop();
      if (ended()) return;
      const holds = c.y * b.w + c.x === here();
      grip.current = {
        from: p,
        at: holds ? spot(b, here()) : null,
        kind,
        out: false,
      };
      setHeld(holds);
      point(aimOf(b, here(), p, p));
    },
    onEnter: (_c, _kind, p) => track(p),
    onTrack: track,
    onUp: () => {
      const a = aim.current;
      const kind = grip.current?.kind;
      if (kind === undefined) return;
      drop();
      if (!a) return;
      if (a.to >= 0) tick(kind);
      go(a.dir);
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const dir = dirOfKey(e.key);
    if (!dir && e.key !== "Backspace") return;
    e.preventDefault();
    rootRef.current?.setAttribute("data-kbd", "");
    drop();
    if (dir) go(dir);
    else undo();
  };

  const isLost = dead && told;
  const rowCol = (i: number) => ({
    row: String(spot(b, i).y + 1),
    col: String(spot(b, i).x + 1),
  });
  // Not while the solution plays, over and over.
  let said = "";
  if (!props.revealed)
    said = isGoal(b, at)
      ? t("jump.goal")
      : t("jump.here", { ...rowCol(at), n: String(b.far[at]) });
  const cell = Math.min(CELL_PX, BOARD_MAX / Math.max(b.w, b.h));
  const [nx, ny] = nudge ? DELTA[nudge.dir] : [0, 0];

  return (
    <div
      class={shake ? "jump anim-shake" : "jump"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <svg
        ref={rootRef}
        class="bf-grid jump-board"
        viewBox={viewOf(b)}
        style={{ maxWidth: `${Math.round((b.w + 2 * PAD) * cell)}px` }}
        role="application"
        aria-label={t("jump.board")}
        tabindex={review ? undefined : 0}
        data-state={review ? "review" : "play"}
        onKeyDown={review ? undefined : onKeyDown}
        onFocusOut={() => rootRef.current?.removeAttribute("data-kbd")}
      >
        <Outline
          b={cells}
          draw={(i) => <Cell far={b.far[i] ?? -1} been={walk.includes(i)} />}
        />
        {ways.map(({ dir, to }) => (
          <g
            key={to}
            class={to === over ? "jump-to is-over" : "jump-to"}
            transform={`translate(${spot(b, to).x} ${spot(b, to).y})`}
            {...{
              role: "button",
              tabindex: -1,
              "aria-label": t("jump.way", rowCol(to)),
              // The pointer has its own way; this one is a screen reader's.
              onClick: (e: MouseEvent) => {
                if (e.detail === 0) go(dir);
              },
            }}
          >
            <Way />
          </g>
        ))}
        {hinted === moves && (
          <circle
            key={hintKey}
            class="jump-hint"
            cx={spot(b, at).x + 0.5}
            cy={spot(b, at).y + 0.5}
            r={0.43}
          />
        )}
        <g ref={piece} class={held ? "jump-at is-held" : "jump-at"}>
          <g class="jump-lift">
            <g
              key={`${walk.length} ${at} ${nudge?.n ?? 0}`}
              class={nudge ? "jump-fly is-nudge" : "jump-fly"}
              style={{ "--nx": `${nx * 0.13}px`, "--ny": `${ny * 0.13}px` }}
            >
              <Piece far={b.far[at] ?? 0} isDead={isLost} />
            </g>
          </g>
        </g>
      </svg>
      <p class="jump__note" role="status">
        {isLost && <span>{t("jump.dead")}</span>}
      </p>
      <span class="sr-only" aria-live="polite">
        {said}
      </span>
    </div>
  );
}
