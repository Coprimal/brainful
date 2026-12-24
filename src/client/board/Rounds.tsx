import { useRef } from "preact/hooks";
import { addMessages, useT } from "../i18n";
import "./rounds.css";

// The line above a board that shows one question of a round at a time: a
// number for each question, and how a check that failed went. The answers are
// checked together; the player learns how many are right, not which.

addMessages({
  en: {
    "rounds.questions": "Questions",
    "rounds.open": "Question {n}",
    "rounds.answered": "Question {n}, answered",
    "rounds.right": "{n} of {all} right",
  },
  vi: {
    "rounds.questions": "Các câu hỏi",
    "rounds.open": "Câu {n}",
    "rounds.answered": "Câu {n}, đã trả lời",
    "rounds.right": "Đúng {n}/{all} câu",
  },
});

type Props = {
  /** For each question whether it has an answer. */
  answered: readonly boolean[];
  /** The question shown. */
  at: number;
  onGo: (i: number) => void;
  /** How many were right at the last check, until an answer changes. */
  right: number | null;
  /** Failed checks so far: an equal count is read out again. */
  fails: number;
  /** All are right; the numbers only lead to the questions. */
  review?: boolean;
};

// A press leaves the focus on the board, where Enter checks. In a review the
// focus comes here, for the arrow keys.
const keepFocus = (e: MouseEvent) => e.preventDefault();

export function Rounds(props: Props) {
  const { answered, at, onGo, right, fails, review } = props;
  const t = useT();
  const marksRef = useRef<HTMLFieldSetElement>(null);
  /** The arrows go through the questions, and the focus with them. */
  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const to = Math.min(answered.length - 1, Math.max(0, at + by));
    onGo(to);
    marksRef.current?.querySelectorAll("button")[to]?.focus();
  };
  return (
    <div class="rounds" data-state={review ? "review" : "play"}>
      <fieldset
        ref={marksRef}
        class="rounds__marks"
        aria-label={t("rounds.questions")}
      >
        {answered.map((isAnswered, i) => (
          <button
            key={i}
            type="button"
            class={isAnswered ? "rounds__mark is-answered" : "rounds__mark"}
            aria-current={i === at ? "step" : undefined}
            aria-label={t(isAnswered ? "rounds.answered" : "rounds.open", {
              n: `${i + 1}`,
            })}
            onMouseDown={review ? undefined : keepFocus}
            onClick={() => onGo(i)}
            onKeyDown={onKeyDown}
          >
            <span>{i + 1}</span>
          </button>
        ))}
      </fieldset>
      <span class="rounds__right" role="status">
        {right !== null && (
          <span key={fails}>
            {t("rounds.right", { n: `${right}`, all: `${answered.length}` })}
          </span>
        )}
      </span>
    </div>
  );
}
