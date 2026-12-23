import { useEffect, useRef, useState } from "preact/hooks";
import type { MatrixData } from "../../../core/types/matrix-sim.ts";
import { rulesOf } from "../../../core/types/matrix-solve.ts";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  hintRule,
  nextHint,
  nextOpen,
  type Picks,
  picked,
  reviewPicks,
  rightOf,
  startOf,
  submissionOf,
} from "./logic.ts";
import { QuestionGrid } from "./QuestionGrid.tsx";
import { Tile } from "./Shapes.tsx";
import { pictureText, rightText, ruleText } from "./words.ts";
import "./view.css";

addMessages({
  en: {
    "matrix.questions": "Questions",
    "matrix.question": "Question {n}",
    "matrix.answered": "Question {n}, answered",
    "matrix.now": "Question {n} of {all}",
    "matrix.row": "Row {n}: {list}",
    "matrix.gap": "empty place",
    "matrix.options":
      "Pictures to choose from. Keys 1 to 6 pick one, left and right change the question.",
  },
  vi: {
    "matrix.questions": "Các câu",
    "matrix.question": "Câu {n}",
    "matrix.answered": "Câu {n}, đã trả lời",
    "matrix.now": "Câu {n} trên {all}",
    "matrix.row": "Hàng {n}: {list}",
    "matrix.gap": "ô trống",
    "matrix.options":
      "Các hình để chọn. Phím 1 đến 6 để chọn, trái và phải để đổi câu.",
  },
});

/** How long a pick is seen in its place before the next question (ms). */
const REST_MS = 400;
const CELL_MAX = 84;

type Play = {
  picks: Picks;
  /** The question shown. */
  at: number;
  /** Questions whose rule a hint has told. */
  told: readonly number[];
  /** How many were right at the last check, until an answer changes. */
  right: number | null;
};
type Step = Pick<Play, "picks" | "at">;

export default function MatrixView(props: ViewProps) {
  const { level, locale, mode, onSubmit, resetKey, undoKey, onCanUndo } = props;
  const { hintKey, submission } = props;
  const d = level.data as MatrixData;
  const t = useT();
  const review = mode === "review";
  const fresh = (): Play => ({
    picks: review ? reviewPicks(d, submission) : startOf(d),
    at: 0,
    told: [],
    right: null,
  });
  const [play, setPlay] = useState(fresh);
  const playRef = useRef(play);
  /** The picks before each change, for undo. */
  const past = useRef<Step[]>([]);
  /** Failed checks: each one shakes the grid again. */
  const [fails, setFails] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const { picks, at, told, right } = play;
  const q = d.questions[at];
  const all = d.questions.length;

  const show = (next: Partial<Play>) => {
    clearTimeout(timer.current);
    playRef.current = { ...playRef.current, ...next };
    setPlay(playRef.current);
    onCanUndo(!review && past.current.length > 0);
  };
  const pick = (n: number, at = playRef.current.at) => {
    const now = playRef.current;
    const sent = submissionOf(now.picks);
    if (review || (sent && rightOf(d, now.picks) === all)) return;
    if (now.picks[at] !== n) {
      const picks = picked(now.picks, at, n);
      past.current.push({ picks: now.picks, at });
      show({ picks, at, right: null });
      const done = submissionOf(picks);
      if (done && !onSubmit(done).ok) {
        show({ right: rightOf(d, picks) });
        setFails((f) => f + 1);
      }
    }
    const next = nextOpen(playRef.current.picks, at);
    clearTimeout(timer.current);
    if (next !== null)
      timer.current = setTimeout(() => show({ at: next }), REST_MS);
  };
  const undo = () => {
    const last = past.current.pop();
    if (review || !last) return;
    // A full round was checked before: its count comes back.
    const full = submissionOf(last.picks) !== null;
    show({ ...last, right: full ? rightOf(d, last.picks) : null });
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (review) show({ picks: reviewPicks(d, submission), right: null });
  }, [review, d, submission]);

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    past.current = [];
    show(fresh());
    setFails(0);
  }, [resetKey]);

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]);

  // The first press tells a rule, the second puts the right picture in.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review) return;
    const now = playRef.current;
    const hint = nextHint(d, now.picks, now.at, now.told);
    if (hint?.kind === "rule")
      show({ at: hint.at, told: [...now.told, hint.at] });
    else if (hint) pick(hint.n, hint.at);
  }, [hintKey]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // A held Enter would answer one question after the other.
    if (e.key === "Enter" && e.repeat) return e.preventDefault();
    const n = Number(e.key);
    const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (turn)
      show({ at: Math.min(all - 1, Math.max(0, playRef.current.at + turn)) });
    else if (e.key === "Backspace") undo();
    else if (n >= 1 && n <= (q?.options.length ?? 0)) {
      if (!e.repeat) pick(n - 1);
    } else return;
    e.preventDefault();
  };

  if (!q) return null;
  const mine = picks[at];
  const put = mine === null || mine === undefined ? undefined : q.options[mine];
  const hinted = !review && told.includes(at) ? hintRule(q) : undefined;
  const rules = review ? rulesOf(q) : hinted ? [hinted] : [];

  return (
    <div class="matrix" data-state={review ? "review" : "play"}>
      <div class="matrix__top">
        <fieldset class="matrix__marks" aria-label={t("matrix.questions")}>
          {picks.map((p, i) => (
            <button
              key={i}
              type="button"
              class={p === null ? "matrix__mark" : "matrix__mark is-answered"}
              aria-current={i === at ? "step" : undefined}
              aria-label={t(
                p === null ? "matrix.question" : "matrix.answered",
                { n: `${i + 1}` },
              )}
              onClick={() => show({ at: i })}
              onKeyDown={onKeyDown}
            >
              <span>{i + 1}</span>
            </button>
          ))}
        </fieldset>
        <span class="matrix__right" role="status">
          {/* A new node each time, so an equal count is read out again */}
          {right !== null && (
            <span key={fails}>{rightText(right, all, locale)}</span>
          )}
        </span>
      </div>
      <div class="matrix__play">
        <div
          key={fails}
          class={fails > 0 ? "matrix__grid anim-shake" : "matrix__grid"}
          aria-hidden="true"
        >
          <div key={at} class="matrix__in">
            <QuestionGrid
              cells={q.cells}
              pick={put}
              axis={hinted?.axis}
              cellMax={CELL_MAX}
            />
          </div>
        </div>
        <div class="sr-only">
          <p aria-live="polite">
            {t("matrix.now", { n: `${at + 1}`, all: `${all}` })}
          </p>
          {[0, 1, 2].map((row) => (
            <p key={row}>
              {t("matrix.row", {
                n: `${row + 1}`,
                list: [0, 1, 2]
                  .map((col) => q.cells[row * 3 + col] ?? put)
                  .map((p) => (p ? pictureText(p, locale) : t("matrix.gap")))
                  .join("; "),
              })}
            </p>
          ))}
        </div>
        <fieldset class="matrix__options" aria-label={t("matrix.options")}>
          {q.options.map((p, i) => (
            <button
              // The place, not the picture: the keyboard stays where it is.
              key={i}
              type="button"
              class="matrix__option"
              tabIndex={0}
              disabled={review}
              aria-pressed={i === mine}
              aria-label={pictureText(p, locale)}
              onClick={() => pick(i)}
              onKeyDown={onKeyDown}
            >
              <span key={at} class="matrix__in">
                <Tile p={p} />
              </span>
            </button>
          ))}
        </fieldset>
      </div>
      <div class="matrix__rules" role="status">
        {rules.map((rule) => (
          <p key={`${at}${rule.prop}`}>{ruleText(rule, locale)}</p>
        ))}
      </div>
    </div>
  );
}
