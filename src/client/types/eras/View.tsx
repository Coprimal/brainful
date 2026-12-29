import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { MAX_MOVES, replayRoom } from "../../../core/room.ts";
import {
  type Era,
  gameOf,
  type Place,
  parsePlace,
  type State,
  step,
} from "../../../core/types/eras-sim.ts";
import { DeadLine } from "../../board/DeadLine";
import { Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useReplay } from "../../board/replay";
import { createHints, reviewMoves, stateOf } from "../../board/room.ts";
import { CELL_FLOOR, CELL_MAX, fitWidth, GRID_PAD } from "../../board/size";
import { DELTA, type Dir, dirOfKey, target } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { type StepResult, useWalk, type WalkOptions } from "../../board/walk";
import { addMessages, useT } from "../../i18n";
import { Button } from "../../ui/Button";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  facingOf,
  lastDeed,
  letterOfTap,
  otherEra,
  whyNoJump,
} from "./logic.ts";
import { At, Ring, Scene, Walker } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "eras.board":
      "Then and Now: one room in two times. Arrow keys or W, A, S, D walk one step and push a crate ahead; Space jumps to the other time; Backspace takes a move back.",
    "eras.then": "Then",
    "eras.now": "Now",
    "eras.here": "you are here",
    "eras.jump.then": "Jump to then",
    "eras.jump.now": "Jump to now",
    "eras.no.tree": "A tree stands there now.",
    "eras.no.wall": "There was a wall then.",
    "eras.no.crate-then": "A crate stood there then.",
    "eras.no.crate-now": "A crate stands there now.",
    "eras.in.then": "Now you are in the past.",
    "eras.in.now": "Now you are in the present.",
    "eras.remade": "That push changed the present.",
    "eras.back": "No way on from there, so the hint went back a little.",
    "eras.dead": "No way to finish from here. Undo or reset.",
  },
  vi: {
    "eras.board":
      "Xưa và nay: một căn phòng ở hai thời. Phím mũi tên hoặc W, A, S, D để đi từng bước và đẩy thùng phía trước; phím cách để nhảy sang thời kia; Backspace để lùi lại.",
    "eras.then": "Ngày xưa",
    "eras.now": "Ngày nay",
    "eras.here": "bạn ở đây",
    "eras.jump.then": "Về ngày xưa",
    "eras.jump.now": "Tới ngày nay",
    "eras.no.tree": "Chỗ đó ngày nay có cây.",
    "eras.no.wall": "Ngày xưa chỗ đó là tường.",
    "eras.no.crate-then": "Chỗ đó ngày xưa có thùng.",
    "eras.no.crate-now": "Chỗ đó ngày nay có thùng.",
    "eras.in.then": "Bạn đang ở ngày xưa.",
    "eras.in.now": "Bạn đang ở ngày nay.",
    "eras.remade": "Cú đẩy đó đã làm ngày nay thay đổi.",
    "eras.back": "Từ chỗ đó hết đường đi, nên gợi ý đã lùi lại một chút.",
    "eras.dead": "Hết đường giải rồi. Hãy hoàn tác hoặc làm lại.",
  },
});

/** One step of a hint, and of admin's solution, played back (ms). */
const HINT_MS = 180;
const SOLUTION_MS = 380;
/** A dead end is looked for so long after a move (ms). */
const DEAD_MS = 300;
const ERAS = ["then", "now"] as const satisfies readonly Era[];
/**
 * How high a board gets where two stand one under the other (px): with the
 * shell, both and the line under them fit a phone of 390 x 844.
 */
const NARROW_MAX = 230;

/** A refused move, shown anew for each `n`: a push `dir`, or a jump. */
type Bump = { n: number; dir: Dir | null };

export default function ErasView(props: ViewProps) {
  const place = useMemo(() => parsePlace(props.level.data), [props.level.data]);
  return place ? <ErasBoard {...props} place={place} /> : null;
}

function ErasBoard(props: ViewProps & { place: Place }) {
  const { place, mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey, paused } = props;
  const { w, h } = place;
  const t = useT();
  const game = useMemo(() => gameOf(place), [place]);
  const review = mode === "review";
  const [moves, setMoves] = useState(() =>
    review ? reviewMoves(game, submission) : "",
  );
  const movesRef = useRef(moves);
  const stateRef = useRef<State>(stateOf(game, moves));
  const [shake, setShake] = useState(false);
  const [bumped, setBumped] = useState<Bump | null>(null);
  const count = useRef(0);
  // The play after which nothing wins; every longer one is lost too.
  const [lostFrom, setLostFrom] = useState<string | null>(null);
  const thenRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const nowRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // `left`: how many of the last moves the picture still holds back.
  const [left, play] = useReplay(
    revealed ? SOLUTION_MS : HINT_MS,
    revealed ? moves.length : 0,
  );

  const show = (next: string) => {
    const { era } = stateRef.current;
    movesRef.current = next;
    stateRef.current = stateOf(game, next);
    // A drag that held the walker does not go on in the other time.
    if (stateRef.current.era !== era) dropGestures();
    setMoves(next);
    setBumped(null);
  };
  const solved = () => game.isWon(stateRef.current);
  const isFull = () => movesRef.current.length >= MAX_MOVES;

  /** One step: walked, refused by a crate that can't move, or refused. */
  const walk = (dir: Dir, aside = false): StepResult => {
    if (review || solved()) return "no";
    const state = stateRef.current;
    // A drag's second choice only walks: a push is always meant.
    if (aside && state[state.era].includes(target(w, h, state.at, dir)))
      return "no";
    play(0);
    const r = step(place, state, dir);
    if ("reason" in r) return r.reason === "crate-blocked" ? "bump" : "no";
    if (isFull()) return "no";
    show(movesRef.current + dir);
    return "moved";
  };

  const bump = (dir: Dir, kind: string) => {
    setBumped({ n: ++count.current, dir });
    tick(kind);
  };

  const jump = () => {
    if (review || solved()) return;
    play(0);
    const why = whyNoJump(place, stateRef.current);
    if (why) {
      setBumped({ n: ++count.current, dir: null });
      // The toasts are a live region themselves.
      toast(t(`eras.no.${why}`));
    } else if (!isFull()) show(`${movesRef.current}J`);
  };

  const undo = () => {
    if (review || movesRef.current === "" || solved()) return;
    play(0);
    show(movesRef.current.slice(0, -1));
  };

  // Won: submitted at once, while the picture may still walk there.
  useEffect(() => {
    if (review || !solved()) return;
    if (!onSubmit({ moves }).ok) setShake(true);
  }, [moves]); // eslint-disable-line

  // Review shows the end; admin's solution plays from the start, over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewMoves(game, submission);
    show(past);
    if (revealed) play(past.length);
  }, [review, game, submission, revealed]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    show("");
    play(0);
    setShake(false);
    dropGestures();
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]); // eslint-disable-line

  // The solution is found once, soon after the board shows, never in a click.
  const hints = useMemo(() => createHints(game), [game]);
  useEffect(() => {
    const timer = setTimeout(hints.prepare, 300);
    return () => clearTimeout(timer);
  }, [hints]);

  // Each Hint press goes on to the next push or jump, or to the end.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solved()) return;
    const from = movesRef.current.length;
    const hint = hints.next(movesRef.current);
    show(hint.moves);
    play(Math.max(0, hint.moves.length - from));
    if (hint.kind === "back") toast(t("eras.back"));
  }, [hintKey]); // eslint-disable-line

  // Looked for once the player rests, never in a press.
  const dead = !review && lostFrom !== null && moves.startsWith(lostFrom);
  useEffect(() => {
    if (review || dead || moves === "" || solved()) return;
    const timer = setTimeout(() => setLostFrom(hints.lostFrom(moves)), DEAD_MS);
    return () => clearTimeout(timer);
  }, [review, dead, moves, hints]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && moves.length > 0);
  }, [moves, review, onCanUndo]);

  /** The gestures on the board of `era`; only the time one is in has a walker. */
  const gesturesOn = (era: Era): WalkOptions => ({
    w,
    h,
    enabled: !review,
    at: () => (stateRef.current.era === era ? stateRef.current.at : -1),
    done: solved,
    step: (dir, aside) => {
      const r = walk(dir, aside);
      // Without a walker here useWalk can't tell which cell was bumped into.
      if (r !== "bump" || stateRef.current.era === era) return r;
      bump(dir, "");
      return "no";
    },
    bump,
    tap: (cell) => {
      const letter = letterOfTap(place, stateRef.current, era, cell);
      if (letter === "J") jump();
      else if (letter && walk(letter) === "bump") bump(letter, "");
    },
  });
  const dropThen = useWalk(thenRef, gesturesOn("then"));
  const dropNow = useWalk(nowRef, gesturesOn("now"));
  const dropGestures = () => {
    dropThen();
    dropNow();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const dir = dirOfKey(e.key);
    if (!dir && e.key !== " " && e.key !== "Backspace") return;
    e.preventDefault();
    if (dir) {
      // A held arrow into a stuck crate bumps once, not at every repeat.
      if (walk(dir) === "bump" && !e.repeat) bump(dir, "");
    } else if (e.key === "Backspace") undo();
    else if (!e.repeat) jump();
  };

  // The shell hands the board every key pressed elsewhere but Space, which
  // belongs to a focused button. With no focus at all it jumps.
  const latestKey = useRef(onKeyDown);
  latestKey.current = onKeyDown;
  useEffect(() => {
    if (review || paused) return;
    const onSpace = (e: KeyboardEvent) => {
      if (e.key === " " && !e.defaultPrevented && e.target === document.body)
        latestKey.current(e);
    };
    window.addEventListener("keydown", onSpace);
    return () => window.removeEventListener("keydown", onSpace);
  }, [review, paused]);

  const shown = moves.slice(0, Math.max(0, moves.length - left));
  const { state, deed } = useMemo(() => {
    const { states } = replayRoom(game, shown);
    const state = states[states.length - 1] as State;
    return { state, deed: lastDeed(shown, states[states.length - 2], state) };
  }, [game, shown]);
  const facing = facingOf(shown);
  const push = bumped?.dir ? { n: bumped.n, dir: bumped.dir } : null;
  const [nx, ny] = push ? DELTA[push.dir] : [0, 0];

  // As wide as its Grid at any time, also when that follows the room
  const widthAt = (cell: number) =>
    fitWidth(
      Math.round((w + 2 * GRID_PAD) * cell),
      CELL_FLOOR * w,
      (w + 2 * GRID_PAD) / (h + 2 * GRID_PAD),
    );
  const narrow = Math.min(CELL_MAX, Math.floor(NARROW_MAX / h));
  const goal = otherEra(state.era);
  const walls = place.cells.map((c) => c === "#");

  const board = (era: Era) => {
    const isHere = era === state.era;
    const word = t(`eras.${era}`);
    return (
      <div key={era} class="eras__time" data-here={isHere ? "" : undefined}>
        <p class="eras__label" dir="auto">
          <span class="eras__word" data-word={word}>
            {word}
          </span>
          <span class="eras__here" aria-hidden="true">
            {t("eras.here")}
          </span>
        </p>
        <Grid
          w={w}
          h={h}
          cellMax={CELL_MAX}
          label={word}
          rootRef={era === "then" ? thenRef : nowRef}
        >
          {/* Else the grid lines show through the pale walls */}
          <g class="eras-under">
            <WallBlocks board={{ w, h, walls }} />
          </g>
          <g class="eras-room">
            <Scene
              place={place}
              state={state}
              era={era}
              shaken={
                push && isHere
                  ? { n: push.n, cell: target(w, h, state.at, push.dir) }
                  : null
              }
            />
          </g>
          <At i={state.at} w={w}>
            <g class={isHere ? "eras-shown" : "eras-shown is-on"}>
              <g
                key={bumped && !push ? bumped.n : 0}
                class={bumped && !push ? "eras-shake" : undefined}
              >
                <Ring />
              </g>
            </g>
            <g class={isHere ? "eras-shown is-on" : "eras-shown"}>
              <g
                key={push?.n ?? 0}
                class={push ? "eras-lean" : undefined}
                style={{ "--nx": String(nx), "--ny": String(ny) }}
              >
                <Walker dir={facing} />
              </g>
            </g>
          </At>
        </Grid>
      </div>
    );
  };

  return (
    <div
      class={shake ? "eras anim-shake" : "eras"}
      style={{
        "--eras-narrow": widthAt(narrow),
        "--eras-wide": widthAt(CELL_MAX),
      }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        class="eras__times"
        data-still={review ? "" : undefined}
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("eras.board")}
        onKeyDown={onKeyDown}
      >
        {ERAS.map(board)}
      </div>
      <Button
        variant="secondary"
        class="eras__jump"
        disabled={review}
        onClick={jump}
      >
        <span class="eras__jump-text">
          {ERAS.map((era) => (
            <span key={era} class={era === goal ? "is-on" : undefined}>
              {t(`eras.jump.${era}`)}
            </span>
          ))}
        </span>
      </Button>
      <DeadLine text={dead ? t("eras.dead") : null} />
      <span class="sr-only" aria-live="polite">
        {/* A new one per move, so the same words are said again */}
        {deed && (
          <span key={shown.length}>
            {t(deed === "jumped" ? `eras.in.${state.era}` : "eras.remade")}
          </span>
        )}
      </span>
    </div>
  );
}
