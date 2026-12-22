import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  type Board,
  isSolved,
  parseBoard,
} from "../../../core/types/push-sim.ts";
import { stuckCrates } from "../../../core/types/push-solve.ts";
import { Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useReplay } from "../../board/replay";
import { boardSize } from "../../board/size";
import { DELTA, type Dir, dirOfKey, target } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { type StepResult, useWalk } from "../../board/walk";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  createHints,
  isDead,
  reviewMoves,
  type State,
  stateOf,
  walk,
} from "./logic.ts";
import { At, Crate, Player, Spot } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "push.board":
      "Crates board. Arrow keys or W, A, S, D walk one step and push a crate ahead; Backspace takes it back.",
    "push.count": "{n} of {total} crates on a spot",
    "push.back":
      "The way on from there is unclear, so the hint went back to an earlier step.",
    "push.dead": "No way to finish from here. Undo or reset.",
  },
  vi: {
    "push.board":
      "Bàn Đẩy thùng. Phím mũi tên hoặc W, A, S, D để đi từng bước và đẩy thùng phía trước; Backspace để lùi lại.",
    "push.count": "{n} trên {total} thùng đã vào ô",
    "push.back":
      "Từ chỗ đó chưa rõ đường đi tiếp, nên gợi ý đưa bạn về một bước trước đó.",
    "push.dead": "Hết đường giải rồi. Hãy hoàn tác hoặc làm lại.",
  },
});

/** One step of a hint, and of admin's solution, played back (ms). */
const HINT_MS = 110;
const SOLUTION_MS = 240;
/** A dead end is told once the pushed crate has landed (ms). */
const DEAD_MS = 150;

// Keyed one-shot animations: a push that a crate refused.
type Bump = { i: number; n: number; dir: Dir };

export default function PushView(props: ViewProps) {
  const board = useMemo(() => parseBoard(props.level.data), [props.level.data]);
  return board ? <PushBoard {...props} board={board} /> : null;
}

function PushBoard(props: ViewProps & { board: Board }) {
  const { board, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const { w, h } = board;
  const t = useT();
  const review = mode === "review";
  const [moves, setMoves] = useState(() =>
    review ? reviewMoves(board, props.submission) : "",
  );
  const movesRef = useRef(moves);
  const stateRef = useRef<State>(stateOf(board, moves));
  const [shake, setShake] = useState(false);
  const [bumped, setBumped] = useState<Bump | null>(null);
  // The play whose last push made the board unsolvable; every longer play is
  // dead too, and undoing that push brings the board back.
  const [deadFrom, setDeadFrom] = useState<string | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // The hint's steps, and the whole solution in admin's review, are shown one
  // by one; `left` is how many of the last moves the picture holds back.
  const [left, play] = useReplay(
    props.revealed ? SOLUTION_MS : HINT_MS,
    props.revealed ? moves.length : 0,
  );

  const show = (next: string, state?: State) => {
    movesRef.current = next;
    stateRef.current = state ?? stateOf(board, next);
    setMoves(next);
    setBumped(null);
  };
  const solved = () => isSolved(board, stateRef.current);

  /** One step: walked, refused by a crate that can't move, or refused. */
  const apply = (dir: Dir, aside = false): StepResult => {
    if (review || solved()) return "no";
    const { at, crates } = stateRef.current;
    // A drag's second choice only walks: a push is always meant.
    if (aside && crates.includes(target(w, h, at, dir))) return "no";
    play(0);
    const r = walk(board, movesRef.current, stateRef.current, dir);
    if (!("moves" in r)) return r.reason === "crate-blocked" ? "bump" : "no";
    show(r.moves, r.state);
    return "moved";
  };

  /** The player leans on a crate that can't move and springs back. */
  const bump = (dir: Dir, kind: string) => {
    const i = target(w, h, stateRef.current.at, dir);
    setBumped({ i, dir, n: ++count.current });
    tick(kind);
  };

  const undo = () => {
    if (review || movesRef.current.length === 0) return;
    play(0);
    show(movesRef.current.slice(0, -1));
  };

  // Solved: submitted at once, so no hint can be bought on a solved board,
  // even while the picture still plays a hint's last steps.
  useEffect(() => {
    if (review || moves === "" || !solved()) return;
    if (!onSubmit({ moves }).ok) setShake(true);
  }, [moves]); // eslint-disable-line

  // Review shows the solved board with no input; admin's solution plays the
  // moves from the start, over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewMoves(board, props.submission);
    show(past);
    if (props.revealed) play(past.length);
  }, [review, board, props.submission, props.revealed]); // eslint-disable-line

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    show("");
    play(0);
    setShake(false);
    dropGesture();
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // The level's solution is found once, soon after the board shows and never
  // inside a click.
  const hints = useMemo(() => createHints(board), [board]);
  useEffect(() => {
    const timer = setTimeout(hints.prepare, 300);
    return () => clearTimeout(timer);
  }, [hints]);

  // Each Hint press makes the next push, with the walk to it.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solved()) return;
    const from = movesRef.current.length;
    const hint = hints.next(movesRef.current);
    show(hint.moves);
    play(Math.max(0, hint.moves.length - from));
    if (hint.kind === "back") toast(t("push.back"));
  }, [hintKey]); // eslint-disable-line

  // Only a push can end the game, so only a push is checked.
  const crateCells = stateRef.current.crates.join();
  useEffect(() => {
    if (review || moves === "" || solved()) return;
    const state = stateRef.current;
    const timer = setTimeout(() => {
      if (!isDead(board, state)) return;
      setDeadFrom((d) => (d !== null && moves.startsWith(d) ? d : moves));
    }, DEAD_MS);
    return () => clearTimeout(timer);
  }, [board, review, crateCells]); // eslint-disable-line
  const dead = !review && deadFrom !== null && moves.startsWith(deadFrom);

  useEffect(() => {
    onCanUndo(!review && moves.length > 0);
  }, [moves, review, onCanUndo]);

  const dropGesture = useWalk(rootRef, {
    w,
    h,
    enabled: !review,
    at: () => stateRef.current.at,
    done: solved,
    step: apply,
    bump,
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Backspace") {
      e.preventDefault();
      undo();
      return;
    }
    const dir = dirOfKey(e.key);
    if (!dir) return;
    e.preventDefault();
    // A held arrow into a stuck crate bumps once, not at every repeat.
    if (apply(dir) === "bump" && !e.repeat) bump(dir, "");
  };

  const shown = moves.slice(0, Math.max(0, moves.length - left));
  const state = useMemo(() => stateOf(board, shown), [board, shown]);
  const stuck = dead ? stuckCrates(board, state) : [];
  const facing = (shown.at(-1) ?? "D") as Dir;
  const spots = board.spots.flatMap((spot, i) => (spot ? [i] : []));
  const on = state.crates.filter((c) => board.spots[c]).length;

  const { cell } = boardSize(w, h, Number.POSITIVE_INFINITY);
  const boardW = Math.round((w + 0.1) * cell);
  const [nx, ny] = bumped ? DELTA[bumped.dir] : [0, 0];

  return (
    <div
      class={shake ? "push anim-shake" : "push"}
      style={{ "--push-board-w": `${boardW}px` }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        class="push__board"
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("push.board")}
        onKeyDown={onKeyDown}
      >
        <Grid w={w} h={h} rootRef={rootRef}>
          <WallBlocks board={board} />
          {spots.map((i) => (
            <g key={i} transform={`translate(${i % w} ${Math.floor(i / w)})`}>
              <Spot />
            </g>
          ))}
          {/* By the crate's own index, so each one glides to its new cell */}
          {state.crates.map((c, k) => (
            <At key={k} i={c} w={w}>
              <g
                key={bumped?.i === c ? bumped.n : 0}
                class={bumped?.i === c ? "push-shake is-on" : "push-shake"}
              >
                <Crate on={board.spots[c] ?? false} stuck={stuck.includes(c)} />
              </g>
            </At>
          ))}
          <At i={state.at} w={w}>
            <g
              key={bumped?.n ?? 0}
              class={bumped ? "push-nudge is-on" : "push-nudge"}
              style={{ "--nx": String(nx), "--ny": String(ny) }}
            >
              <Player dir={facing} />
            </g>
          </At>
        </Grid>
      </div>
      <p class="push__dead" role="status">
        {dead && <span>{t("push.dead")}</span>}
      </p>
      <span class="sr-only" aria-live="polite">
        {t("push.count", { n: String(on), total: String(spots.length) })}
      </span>
    </div>
  );
}
