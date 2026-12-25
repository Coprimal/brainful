import { useEffect, useRef, useState } from "preact/hooks";
import { answersOf, type FlagsData } from "../../../core/types/flags-sim.ts";
import { markKeys } from "../../board/keys";
import { addMessages, useT } from "../../i18n";
import { Icon } from "../../ui/Icon";
import type { ViewProps } from "../registry";
import { Flag } from "./Flag.tsx";
import { loadAhead } from "./images.ts";
import {
  answered,
  moveTo,
  nextHint,
  picksOf,
  questionOf,
  type Round,
  shuffled,
  startOf,
  undone,
} from "./logic.ts";
import { NAMES } from "./names.ts";
import "./view.css";

addMessages({
  en: {
    "flags.pick": "Answers. Keys 1 to 4 pick one.",
    "flags.flag": "Flag",
    "flags.n": "Flag {n}",
    "flags.name": "Which flag is it: {name}?",
    "flags.which": "Which country has this flag?",
    "flags.right": "Right!",
    "flags.wrong": "Not right. It is: {answer}. It comes back later.",
    "flags.done": "{n} of {all} done",
    "flags.struck": "{answer}, ruled out",
  },
  vi: {
    "flags.pick": "Các đáp án. Phím 1 đến 4 để chọn.",
    "flags.flag": "Lá cờ",
    "flags.n": "Lá cờ {n}",
    "flags.name": "Lá cờ nào là của: {name}?",
    "flags.which": "Lá cờ này của nước nào?",
    "flags.right": "Đúng rồi!",
    "flags.wrong": "Chưa đúng. Đáp án là: {answer}. Nước này sẽ được hỏi lại.",
    "flags.done": "Đã xong {n} trên {all}",
    "flags.struck": "{answer}, đã bị loại",
  },
});

/** How long a pick stays marked before the next country (ms). */
const RIGHT_MS = 400;
const WRONG_MS = 1500;

type Play = {
  round: Round;
  /** The answers of the country asked, as they stand on the board. */
  answers: readonly string[];
  /** Ruled out by a hint. */
  struck: readonly string[];
  /** The answer picked, until the next country comes. */
  picked: string | null;
};

const deal = (d: FlagsData, round: Round): Play => {
  const q = questionOf(d, round);
  return {
    round,
    answers: q ? shuffled(answersOf(q)) : [],
    struck: [],
    picked: null,
  };
};

export default function FlagsView(props: ViewProps) {
  const { level, locale, mode, onSubmit, resetKey, undoKey, onCanUndo } = props;
  const { hintKey } = props;
  const d = level.data as FlagsData;
  const t = useT();
  const review = mode === "review";
  const [play, setPlay] = useState(() => deal(d, startOf(d)));
  const playRef = useRef(play);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The answer the keyboard is on. */
  const [at, setAt] = useState(0);
  const answersRef = useRef<HTMLFieldSetElement>(null);

  const isNames = d.show === "flag";
  const { round, answers, struck, picked } = play;
  const q = questionOf(d, round);
  const nameOf = (code: string) => NAMES.get(code)?.[locale] ?? code;

  const show = (next: Play) => {
    playRef.current = next;
    setPlay(next);
  };
  const dealRound = (next: Round) => {
    clearTimeout(timer.current);
    show(deal(d, next));
  };
  /** Ends the mark of the last pick, if it still stands. */
  const settle = () => {
    const { round, picked } = playRef.current;
    if (picked === null) return;
    dealRound(answered(round, picked === questionOf(d, round)?.ask));
  };
  const pick = (code: string | undefined) => {
    const now = playRef.current;
    const ask = questionOf(d, now.round)?.ask;
    if (review || code === undefined || now.picked !== null) return;
    if (ask === undefined || now.struck.includes(code)) return;
    show({ ...now, picked: code });
    timer.current = setTimeout(settle, code === ask ? RIGHT_MS : WRONG_MS);
    const next = answered(now.round, code === ask);
    if (next.queue.length === 0) onSubmit({ picks: picksOf(d, next) });
  };
  const undo = () => {
    if (review) return;
    settle();
    const back = undone(playRef.current.round);
    if (back) dealRound(back);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(
    () =>
      loadAhead(
        d.questions.map((q) => (d.show === "flag" ? [q.ask] : answersOf(q))),
      ),
    [d],
  );

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    dealRound(startOf(d));
  }, [resetKey]);

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]);

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review) return;
    settle();
    const now = playRef.current;
    const ask = questionOf(d, now.round);
    if (!ask) return;
    const hint = nextHint(ask, now.struck);
    if ("pick" in hint) pick(hint.pick);
    else show({ ...now, struck: hint.strike });
  }, [hintKey]);

  useEffect(() => {
    onCanUndo(!review && round.done.length > 0);
  }, [round, review, onCanUndo]);

  const focus = (i: number) => {
    setAt(i);
    answersRef.current?.querySelectorAll("button")[i]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    markKeys(answersRef.current, e.key);
    // A held Enter would answer one country after the other.
    if (e.key === "Enter" && e.repeat) return e.preventDefault();
    const n = Number(e.key);
    const to = moveTo(at, e.key, answers.length, isNames ? 1 : 2);
    if (to !== null) {
      // The first press only shows where the keyboard is.
      const isOn = answersRef.current?.contains(document.activeElement);
      focus(isOn ? to : at);
    } else if (e.key === "Backspace") undo();
    else if (n >= 1 && n <= answers.length) {
      if (!e.repeat) pick(answers[n - 1]);
    } else return;
    e.preventDefault();
  };

  // The last pick keeps its mark for a moment before the album takes over.
  if (!q || (review && (picked === null || props.revealed)))
    return (
      <ul class="flags-album">
        {d.questions.map(({ ask }) => (
          <li key={ask}>
            <Flag code={ask} />
            <span>{nameOf(ask)}</span>
          </li>
        ))}
      </ul>
    );

  const labelOf = (code: string) =>
    isNames
      ? nameOf(code)
      : t("flags.n", { n: `${answers.indexOf(code) + 1}` });
  const markOf = (code: string) => {
    if (picked !== null && code === q.ask) return "right";
    if (picked === code) return "wrong";
    return struck.includes(code) ? "struck" : undefined;
  };
  const said =
    picked === null
      ? t(isNames ? "flags.which" : "flags.name", { name: nameOf(q.ask) })
      : picked === q.ask
        ? t("flags.right")
        : t("flags.wrong", { answer: labelOf(q.ask) });
  const [n, all] = [
    round.done.length + (picked === q.ask ? 1 : 0),
    d.questions.length,
  ];

  return (
    <div class="flags" data-show={d.show}>
      <div class="flags-top">
        <span class="flags-bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${n / all})` }} />
        </span>
        <span class="flags-count" aria-hidden="true">
          {n} / {all}
        </span>
        <span class="sr-only">
          {t("flags.done", { n: `${n}`, all: `${all}` })}
        </span>
      </div>
      {isNames ? (
        <div class="flags-shown" role="img" aria-label={t("flags.flag")}>
          <Flag code={q.ask} />
        </div>
      ) : (
        <p class="flags-ask">{nameOf(q.ask)}</p>
      )}
      <span class="sr-only" aria-live="polite">
        {said}
      </span>
      <fieldset
        ref={answersRef}
        class="flags-answers"
        aria-label={t("flags.pick")}
      >
        {answers.map((code, i) => {
          const mark = markOf(code);
          const label = labelOf(code);
          return (
            <button
              // The place, not the country: the keyboard stays where it is.
              key={i}
              type="button"
              class="flags-answer"
              data-mark={mark}
              tabIndex={i === at ? 0 : -1}
              aria-label={
                mark === "struck" ? t("flags.struck", { answer: label }) : label
              }
              aria-disabled={picked !== null || mark === "struck"}
              onClick={() => pick(code)}
              onFocus={() => setAt(i)}
              onKeyDown={onKeyDown}
            >
              {isNames ? <span>{nameOf(code)}</span> : <Flag code={code} />}
              {(mark === "right" || mark === "wrong") && (
                <span class="flags-mark">
                  <Icon name={mark === "right" ? "check" : "close"} size={16} />
                </span>
              )}
            </button>
          );
        })}
      </fieldset>
    </div>
  );
}
