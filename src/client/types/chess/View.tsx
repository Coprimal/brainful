import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { moveFocus } from "../../board/keys.ts";
import { type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  answered,
  begin,
  boardOf,
  type ChessData,
  cellsAfter,
  isBlackNext,
  isChecked,
  isLost,
  kingOf,
  menOf,
  moved,
  movesLeft,
  movesOf,
  nextHint,
  type Play,
  reviewPlay,
  type Step,
  spot,
  stepsFrom,
  undone,
} from "./logic.ts";
import { DarkSquares, Missed, Piece, Tint, Way } from "./Shapes.tsx";
import "./view.css";

// The chess board: drag a white piece, or tap it and then a marked square;
// Black answers by itself a moment later. The moves made so far are the one
// source of truth, and every piece glides to where they put it.

addMessages({
  en: {
    "chess.board":
      "Checkmate board. You play White. Arrow keys move over the squares, Space picks a piece up and puts it down on a marked square. Backspace takes the last move back.",
    "chess.square": "Row {row}, column {col}",
    "chess.white": "white {piece}",
    "chess.black": "black {piece}",
    "chess.k": "king",
    "chess.q": "queen",
    "chess.r": "rook",
    "chess.b": "bishop",
    "chess.n": "knight",
    "chess.p": "pawn",
    "chess.empty": "empty",
    "chess.picked": "picked up",
    "chess.way": "it can go here",
    "chess.answer": "Black: {piece} to row {row}, column {col}",
    "chess.left": "Checkmate in {n} moves",
    "chess.leftOne": "Checkmate with this move",
    "chess.mate": "Checkmate",
    "chess.draw": "Black can't move but is not in check. Undo or reset.",
    "chess.over": "The king got away. Undo or reset.",
    "chess.back":
      "There was no mate in time from there, so the hint went back.",
  },
  vi: {
    "chess.board":
      "Bàn Chiếu bí. Bạn cầm quân trắng. Phím mũi tên để đi qua các ô, phím cách để nhấc quân rồi đặt xuống ô được đánh dấu. Backspace để lùi lại một nước.",
    "chess.square": "Hàng {row}, cột {col}",
    "chess.white": "{piece} trắng",
    "chess.black": "{piece} đen",
    "chess.k": "vua",
    "chess.q": "hậu",
    "chess.r": "xe",
    "chess.b": "tượng",
    "chess.n": "mã",
    "chess.p": "tốt",
    "chess.empty": "trống",
    "chess.picked": "đang nhấc",
    "chess.way": "tới được ô này",
    "chess.answer": "Đen: {piece} tới hàng {row}, cột {col}",
    "chess.left": "Chiếu bí trong {n} nước",
    "chess.leftOne": "Chiếu bí ngay nước này",
    "chess.mate": "Chiếu bí",
    "chess.draw":
      "Đen hết nước đi nhưng không bị chiếu. Hãy hoàn tác hoặc làm lại.",
    "chess.over": "Vua đen thoát rồi. Hãy hoàn tác hoặc làm lại.",
    "chess.back": "Từ đó không kịp chiếu bí, nên gợi ý đã lùi lại.",
  },
});

/** Black answers once the white piece has landed, and a moment more (ms). */
const ANSWER_MS = 560;
/** One move of admin's solution, played back (ms). */
const SOLUTION_MS = 900;

export default function ChessView(props: ViewProps) {
  const { level, mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const b = useMemo(() => boardOf(level.data as ChessData), [level.data]);
  const t = useT();
  const review = mode === "review";
  const [play, setPlay] = useState<Play>(() =>
    review ? reviewPlay(b, submission) : begin(b),
  );
  const playRef = useRef(play);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [shake, setShake] = useState(false);
  // The square the keys are on, and that of the piece picked up, or -1.
  const [at, setAt] = useState(() => kingOf(b.start, "white"));
  const [picked, setPicked] = useState(-1);
  const pickedRef = useRef(-1);
  // The square of the piece the last hint pointed at, or -1.
  const [hinted, setHinted] = useState(-1);
  const hintedRef = useRef(-1);
  // The piece held last: it is drawn over the others.
  const [top, setTop] = useState(-1);
  const [nudged, setNudged] = useState({ id: -1, n: 0 });
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // The piece under the finger: its square, where it was taken hold of, and
  // whether it was picked up before.
  const grip = useRef<{ i: number; from: Point; was: boolean } | null>(null);
  const drag = useRef<SVGGElement>(null);
  const [held, setHeld] = useState(-1);
  const over = useRef<Step | null>(null);
  const [overSquare, setOverSquare] = useState(-1);
  const [left, replay] = useReplay(
    SOLUTION_MS,
    revealed ? play.line.length : 0,
  );

  const ended = () => review || solvedRef.current;
  const pick = (i: number) => {
    pickedRef.current = i;
    setPicked(i);
  };
  const point = (i: number) => {
    hintedRef.current = i;
    setHinted(i);
  };
  const aim = (step: Step | null) => {
    over.current = step;
    setOverSquare(step?.to ?? -1);
  };
  /** Puts the held piece `off` its square. */
  const place = (i: number, off: Point) => {
    const { x, y } = spot(b, i);
    if (drag.current)
      drag.current.style.transform = `translate(${x + off.x}px, ${y + off.y}px)`;
  };
  /** Lets go of the held piece: it glides home from the finger, or to the
   * square it is put on. */
  const drop = () => {
    drag.current?.classList.remove("is-held");
    if (grip.current) place(grip.current.i, { x: 0, y: 0 });
    grip.current = null;
    setHeld(-1);
    aim(null);
  };
  const focus = (i: number) => {
    setAt(i);
    const { x, y } = spot(b, i);
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${x}"][data-y="${y}"]`)
      ?.focus({ preventScroll: true });
  };
  const show = (next: Play) => {
    playRef.current = next;
    setPlay(next);
    pick(-1);
    point(-1);
  };

  const go = (step: Step) => {
    const next = moved(b, playRef.current, step);
    show(next);
    if (rootRef.current?.contains(document.activeElement)) focus(step.to);
    else setAt(step.to);
    if (next.state !== "mate") return;
    if (onSubmit({ moves: movesOf(next) }).ok) {
      solvedRef.current = true;
      setSolved(true);
    } else setShake(true);
  };
  /** Black's answer, if it is due. */
  const settle = () => {
    if (isBlackNext(playRef.current)) show(answered(b, playRef.current));
  };
  const undo = () => {
    if (!ended() && playRef.current.line.length > 0)
      show(undone(b, playRef.current));
  };
  const nudge = (i: number) => {
    const man = menOf(b, playRef.current.line).find(
      (m) => !m.gone && m.at === i,
    );
    if (man) setNudged(({ n }) => ({ id: man.id, n: n + 1 }));
  };

  useEffect(() => {
    if (review || !isBlackNext(play)) return;
    const timer = setTimeout(() => {
      drop();
      settle();
    }, ANSWER_MS);
    return () => clearTimeout(timer);
  }, [review, b, play]); // eslint-disable-line

  // Review shows the end with no input; admin's solution plays the moves, over
  // and over. After the player's own mate the board is there already.
  useEffect(() => {
    if (!review || solvedRef.current) return;
    drop();
    const past = reviewPlay(b, submission);
    show(past);
    if (revealed) replay(past.line.length);
  }, [review, b, submission, revealed]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    drop();
    replay(0);
    solvedRef.current = false;
    setSolved(false);
    setShake(false);
    show(begin(b));
    setAt(kingOf(b.start, "white"));
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    drop();
    undo();
  }, [undoKey]); // eslint-disable-line

  // The first hint picks up the piece to move, the next one moves it.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (ended()) return;
    drop();
    settle();
    const hint = nextHint(b, playRef.current);
    if (hint.kind === "back") {
      show(hint.play);
      toast(t("chess.back"));
    } else if (hintedRef.current === hint.step.from) go(hint.step);
    else {
      pick(hint.step.from);
      point(hint.step.from);
      setAt(hint.step.from);
    }
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && play.line.length > 0);
  }, [play, review, solved, onCanUndo]);

  /** The held piece follows the finger; the marked square under it lights. */
  const track = (p: Point) => {
    const g = grip.current;
    if (!g) return;
    place(g.i, { x: p.x - g.from.x, y: p.y - g.from.y });
    const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
    const isOn = x >= 0 && y >= 0 && x < b.w && y < b.h;
    const i = isOn ? y * b.w + x : -1;
    const step = stepsFrom(b, playRef.current, g.i).find((s) => s.to === i);
    if (step !== over.current) aim(step ?? null);
  };

  useBoardPointer(rootRef, {
    cols: b.w,
    rows: b.h,
    enabled: !review,
    onDown: (c, kind, p) => {
      drop();
      if (ended()) return;
      const i = c.y * b.w + c.x;
      setAt(i);
      const now = playRef.current;
      const step = stepsFrom(b, now, pickedRef.current).find((s) => s.to === i);
      if (step) {
        tick(kind);
        go(step);
        return;
      }
      if (stepsFrom(b, now, i).length === 0) {
        pick(-1);
        nudge(i);
        return;
      }
      grip.current = { i, from: p, was: pickedRef.current === i };
      setHeld(i);
      setTop(menOf(b, now.line).find((m) => !m.gone && m.at === i)?.id ?? -1);
      pick(i);
    },
    onEnter: (_c, _kind, p) => track(p),
    onTrack: track,
    onUp: (tap) => {
      const g = grip.current;
      if (!g) return;
      const step = over.current;
      drop();
      if (step) go(step);
      else if (!tap || g.was) pick(-1);
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const next = moveFocus(spot(b, at), e.key, b.w, b.h);
    if (next) {
      e.preventDefault();
      focus(next.y * b.w + next.x);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (ended() || e.repeat) return;
      const step = stepsFrom(b, playRef.current, pickedRef.current).find(
        (s) => s.to === at,
      );
      if (step) go(step);
      else if (pickedRef.current === at) pick(-1);
      else if (stepsFrom(b, playRef.current, at).length > 0) pick(at);
      else {
        pick(-1);
        nudge(at);
      }
    } else if (e.key === "Escape" && pickedRef.current >= 0) {
      e.preventDefault();
      pick(-1);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      drop();
      undo();
    }
  };

  const line = play.line.slice(0, Math.max(0, play.line.length - left));
  const isEnd = line.length === play.line.length;
  const cells = cellsAfter(b, line);
  const isMate = isEnd && play.state === "mate";
  const hasMissed = isEnd && isLost(play);
  const last = line[line.length - 1];
  const checked = (["white", "black"] as const).find((side) =>
    isChecked(b, cells, side),
  );
  const ways = review ? [] : stepsFrom(b, play, picked);
  const men = menOf(b, line);
  // In a fixed order, or their glides would start again; only the piece held
  // last goes over the others.
  const drawn = [
    ...men.filter((m) => m.id !== top),
    ...men.filter((m) => m.id === top),
  ];

  const nameOf = (piece: string) => t(`chess.${piece.toLowerCase()}`);
  const where = (i: number) => {
    const { x, y } = spot(b, i);
    return { row: String(y + 1), col: String(x + 1) };
  };
  const label = (i: number) => {
    const piece = cells[i] ?? ".";
    const side = piece < "a" ? "chess.white" : "chess.black";
    const parts = [
      t("chess.square", where(i)),
      piece === "." ? t("chess.empty") : t(side, { piece: nameOf(piece) }),
    ];
    if (i === picked) parts.push(t("chess.picked"));
    if (ways.some((s) => s.to === i)) parts.push(t("chess.way"));
    return parts.join(", ");
  };

  const rest = movesLeft(b, line);
  let note = t("chess.left", { n: String(rest) });
  // While Black is still to answer the last move there is nothing to say.
  if (rest === 1) note = t("chess.leftOne");
  if (rest === 0) note = "";
  if (isMate) note = t("chess.mate");
  else if (hasMissed)
    note = t(play.state === "draw" ? "chess.draw" : "chess.over");

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: keys bubble up from the board's squares
    <div
      class={shake ? "chess anim-shake" : "chess"}
      onKeyDown={review ? undefined : onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Grid
        w={b.w}
        h={b.h}
        class={review ? "chess-board" : "chess-board is-play"}
        label={t("chess.board")}
        rootRef={rootRef}
        cellProps={
          review
            ? undefined
            : (x, y) => {
                const i = y * b.w + x;
                const canGo =
                  ways.some((s) => s.to === i) ||
                  stepsFrom(b, play, i).length > 0;
                return {
                  class: canGo ? "bf-cell is-live" : "bf-cell",
                  role: "button",
                  tabindex: i === at ? 0 : -1,
                  "data-x": x,
                  "data-y": y,
                  "aria-label": label(i),
                  onFocus: () => setAt(i),
                };
              }
        }
        over={
          <g class="chess-men">
            {drawn.map((m) => {
              const { x, y } = spot(b, m.at);
              const isHeld = !m.gone && m.at === held;
              const isUp = isHeld || (!m.gone && m.at === picked);
              return (
                <g
                  key={m.id}
                  ref={isHeld ? drag : undefined}
                  class={["chess-man", m.gone && "is-gone", isHeld && "is-held"]
                    .filter(Boolean)
                    .join(" ")}
                  style={{ transform: `translate(${x}px, ${y}px)` }}
                >
                  <g
                    key={m.id === nudged.id ? nudged.n : 0}
                    class={m.id === nudged.id ? "chess-nudge" : undefined}
                  >
                    <g
                      class={[
                        "chess-lift",
                        isUp && "is-up",
                        isMate && m.piece === "k" && "is-mated",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <Piece piece={m.piece} />
                    </g>
                    {hasMissed && m.piece === "k" && <Missed />}
                  </g>
                </g>
              );
            })}
          </g>
        }
      >
        <DarkSquares b={b} />
        {last && (
          <>
            <Tint b={b} i={last.from} kind="last" />
            <Tint b={b} i={last.to} kind="last" />
          </>
        )}
        {checked && (
          <g key={line.length} class="chess-landed">
            <Tint b={b} i={kingOf(cells, checked)} kind="check" />
          </g>
        )}
        {hinted >= 0 && (
          <rect
            key={hintKey}
            class="chess-hint"
            x={spot(b, hinted).x + 0.05}
            y={spot(b, hinted).y + 0.05}
            width={0.9}
            height={0.9}
            rx={0.12}
          />
        )}
        {ways.map((s) => (
          <g key={s.to} class={s.to === overSquare ? "is-over" : undefined}>
            <Way b={b} i={s.to} takes={cells[s.to] !== "."} />
          </g>
        ))}
      </Grid>
      <p
        class="chess__note"
        data-lost={hasMissed ? "" : undefined}
        role="status"
      >
        {note}
      </p>
      <span class="sr-only" aria-live="polite">
        {!review && last && line.length % 2 === 0
          ? t("chess.answer", {
              piece: nameOf(cells[last.to] ?? "."),
              ...where(last.to),
            })
          : ""}
      </span>
    </div>
  );
}
