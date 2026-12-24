import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { HOME_ANGLE, viewSize } from "../../../core/iso.ts";
import {
  optionsOf,
  type Row,
  type SliceData,
} from "../../../core/types/slice-sim.ts";
import { IsoBoard } from "../../board/IsoBoard";
import { Rounds } from "../../board/Rounds";
import { nextOpen } from "../../board/round.ts";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  nextHint,
  OPEN,
  type Picks,
  picked,
  reviewPicks,
  rightOf,
  startOf,
  submissionOf,
  WHOLE,
} from "./logic.ts";
import { Shape, Solid } from "./Shapes.tsx";
import { shapeText, solidText } from "./words.ts";
import "./view.css";

addMessages({
  en: {
    "slice.board":
      "Slices board. Keys 1 to 4 pick a shape, left and right change the question.",
    "slice.options": "Shapes to choose from",
    "slice.option": "Shape {n}: {text}",
  },
  vi: {
    "slice.board":
      "Bàn Lát cắt. Phím 1 đến 4 để chọn hình, trái và phải để đổi câu.",
    "slice.options": "Các hình để chọn",
    "slice.option": "Hình {n}: {text}",
  },
});

/** How long a pick is seen before the next question (ms). */
const REST_MS = 450;

/** A board as large as a picture of a solid with its plane. */
const BOARD = { w: 3.5, h: 3.5, top: 2.2 };
const SIZE = viewSize({ ...BOARD, angle: HOME_ANGLE }, 0);
const MIDDLE = SIZE.y + SIZE.height / 2;

type Play = {
  picks: Picks;
  /** The question shown. */
  at: number;
  /** For each question how much hints have shown of its cut. */
  stages: readonly number[];
  /** How many were right at the last check, until a pick changes. */
  right: number | null;
};
type Step = Pick<Play, "picks" | "at">;

const NOTHING: never[] = [];

export default function SliceView(props: ViewProps) {
  const { level, locale, mode, onSubmit, resetKey, undoKey, onCanUndo } = props;
  const { hintKey, submission } = props;
  const d = level.data as SliceData;
  const t = useT();
  const review = mode === "review";
  const options = useMemo(() => d.rows.map(optionsOf), [d]);
  const all = d.rows.length;
  const fresh = (): Play => ({
    picks: review ? reviewPicks(d, submission) : startOf(d),
    at: 0,
    stages: d.rows.map(() => (review ? OPEN : WHOLE)),
    right: null,
  });
  const [play, setPlay] = useState(fresh);
  const playRef = useRef(play);
  /** The picks before each change, for undo. */
  const past = useRef<Step[]>([]);
  /** Failed checks: each one is read out again. */
  const [fails, setFails] = useState(0);
  const [shake, setShake] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const { picks, at, stages, right } = play;
  const row = d.rows[at] as Row;
  const stage = stages[at] ?? WHOLE;
  const isRight = (now: Play) => rightOf(d, now.picks) === all;
  const isDone = review || isRight(play);

  const show = (next: Partial<Play>) => {
    clearTimeout(timer.current);
    playRef.current = { ...playRef.current, ...next };
    setPlay(playRef.current);
    onCanUndo(!review && past.current.length > 0);
  };
  const go = (to: number) => {
    if (to !== playRef.current.at) show({ at: to });
  };
  /** One step that Undo takes back; the last open question checks the round. */
  const pick = (n: number, to = playRef.current.at, isHint = false) => {
    const now = playRef.current;
    if (review || isRight(now)) return;
    if (now.picks[to] !== n) {
      past.current.push({ picks: now.picks, at: to });
      const picks = picked(now.picks, to, n);
      show({ picks, at: to, right: null });
      const round = submissionOf(picks);
      // A hint's pick is never a failed try: it is checked only when all are right.
      if (round && isHint && rightOf(d, picks) < all)
        show({ right: rightOf(d, picks) });
      else if (round && !onSubmit(round).ok) {
        show({ right: rightOf(d, picks) });
        setFails((f) => f + 1);
        setShake(true);
      }
    }
    const open = nextOpen(
      playRef.current.picks.map((p) => p !== null),
      to,
    );
    clearTimeout(timer.current);
    if (open !== null)
      timer.current = setTimeout(() => show({ at: open }), REST_MS);
  };
  const undo = () => {
    const last = past.current.pop();
    if (review || !last) return;
    // A full round was checked before: its count comes back.
    const isFull = submissionOf(last.picks) !== null;
    show({ ...last, right: isFull ? rightOf(d, last.picks) : null });
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (review)
      show({
        picks: reviewPicks(d, submission),
        stages: d.rows.map(() => OPEN),
        right: null,
      });
  }, [review, d, submission]);

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    past.current = [];
    show(fresh());
  }, [resetKey]);

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]);

  // The first press draws the line of the cut, the second takes the front half
  // away, the third picks the shape.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review) return;
    const now = playRef.current;
    const hint = nextHint(d, now.picks, now.at, now.stages);
    if (hint?.kind === "show")
      show({
        at: hint.at,
        stages: now.stages.map((s, i) => (i === hint.at ? hint.stage : s)),
      });
    else if (hint) pick(hint.n, hint.at, true);
  }, [hintKey]);

  const onKey = (e: KeyboardEvent) => {
    const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const n = Number(e.key);
    if (turn) go(Math.min(all - 1, Math.max(0, playRef.current.at + turn)));
    else if (e.key === "Backspace") undo();
    else if (n >= 1 && n <= (options[at]?.length ?? 0)) {
      if (!e.repeat) pick(n - 1);
    } else return;
    e.preventDefault();
  };

  return (
    <div
      class={shake ? "slice anim-shake" : "slice"}
      data-state={isDone ? "review" : "play"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Rounds
        answered={picks.map((p) => p !== null)}
        at={at}
        onGo={go}
        right={right}
        fails={fails}
        review={isDone}
      />
      <IsoBoard
        {...BOARD}
        items={NOTHING}
        name={t("slice.board")}
        say={`${at + 1}. ${solidText(row.solid, row.cut, stage, locale)}`}
        review={review}
        onKey={onKey}
        over={(view) => (
          <g key={at} transform={`translate(0 ${MIDDLE.toFixed(1)})`}>
            <Solid
              solid={row.solid}
              cut={row.cut}
              angle={view.angle}
              stage={stage}
            />
          </g>
        )}
      >
        <fieldset
          class="slice__options"
          aria-label={t("slice.options")}
          onKeyDown={(e) => {
            // A held Enter would answer one question after the other.
            if (e.key === "Enter" && e.repeat) e.preventDefault();
          }}
        >
          {options[at]?.map((shape, i) => (
            <button
              // The place, not the shape: the keyboard stays where it is.
              key={i}
              type="button"
              class="slice__option"
              disabled={isDone}
              aria-pressed={picks[at] === i}
              aria-label={t("slice.option", {
                n: `${i + 1}`,
                text: shapeText(shape, locale),
              })}
              onClick={() => pick(i)}
            >
              <span key={at} class="slice__in">
                <Shape shape={shape} />
              </span>
            </button>
          ))}
        </fieldset>
      </IsoBoard>
    </div>
  );
}
