import { useEffect, useRef, useState } from "preact/hooks";
import type { SequenceData } from "../../../core/types/sequence-sim.ts";
import { ruleOf } from "../../../core/types/sequence-solve.ts";
import { NumberPad } from "../../board/NumberPad";
import { padKey } from "../../board/pad.ts";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  clueOf,
  nextHint,
  nextOpen,
  put,
  reviewTyped,
  rightOf,
  startOf,
  submissionOf,
  type Typed,
  type,
} from "./logic.ts";
import { RowLine } from "./RowLine.tsx";
import { rightText, ruleText } from "./words.ts";
import "./view.css";

addMessages({
  en: {
    "sequence.board":
      "Next Number board. Up and down choose a row, digits type its next number, Backspace erases, Enter checks.",
    "sequence.row": "Row {n}: {list}. Next number: {typed}",
    "sequence.none": "empty",
  },
  vi: {
    "sequence.board":
      "Bàn Số tiếp theo. Lên và xuống để chọn dãy, gõ chữ số để điền số tiếp theo, Backspace để xoá, Enter để kiểm tra.",
    "sequence.row": "Dãy {n}: {list}. Số tiếp theo: {typed}",
    "sequence.none": "trống",
  },
});

type Play = {
  typed: Typed;
  /** The row chosen. */
  at: number;
  /** The row was just chosen or checked: the next digit writes over its number. */
  over: boolean;
  /** Rows whose clue a hint has shown. */
  told: readonly number[];
  /** How many were right at the last check, until a number changes. */
  right: number | null;
  solved: boolean;
};
type Step = Pick<Play, "typed" | "at" | "over">;

export default function SequenceView(props: ViewProps) {
  const { level, locale, mode, onSubmit, resetKey, undoKey, onCanUndo } = props;
  const { hintKey, submission } = props;
  const d = level.data as SequenceData;
  const t = useT();
  const review = mode === "review";
  const fresh = (): Play => ({
    typed: review ? reviewTyped(d, submission) : startOf(d),
    at: 0,
    over: false,
    told: [],
    right: null,
    solved: false,
  });
  const [play, setPlay] = useState(fresh);
  const playRef = useRef(play);
  /** The numbers before each change, for undo. */
  const past = useRef<Step[]>([]);
  /** Failed checks: a new node each time, so an equal count is read again. */
  const [fails, setFails] = useState(0);
  const [shake, setShake] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);

  const { typed, at, over, told, right, solved } = play;
  const all = d.rows.length;

  const show = (next: Partial<Play>) => {
    playRef.current = { ...playRef.current, ...next };
    setPlay(playRef.current);
    onCanUndo(!review && past.current.length > 0);
  };
  /** One step that Undo takes back. */
  const write = (digits: string, to = playRef.current.at) => {
    const now = playRef.current;
    if (review || now.solved) return;
    if (now.typed[to] === digits) return show({ over: false });
    past.current.push({ typed: now.typed, at: to, over: now.over });
    show({
      typed: put(now.typed, to, digits),
      at: to,
      over: false,
      right: null,
    });
  };
  const enter = (key: number | "erase") => {
    const now = playRef.current;
    const digits = now.typed[now.at] ?? "";
    write(key === "erase" ? digits.slice(0, -1) : type(digits, key, now.over));
  };
  /** Goes to an empty box while there is one; then hands the round in. */
  const check = () => {
    const now = playRef.current;
    if (review || now.solved) return;
    const open = nextOpen(now.typed, now.at);
    if (open !== null) return show({ at: open });
    const round = submissionOf(now.typed);
    if (!round) return;
    if (onSubmit(round).ok) return show({ solved: true, right: null });
    show({ right: rightOf(d, now.typed), over: true });
    setFails((f) => f + 1);
    setShake(true);
  };

  useEffect(() => {
    if (review) show({ typed: reviewTyped(d, submission), right: null });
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
    const last = past.current.pop();
    if (!review && last) show({ ...last, right: null });
  }, [undoKey]);

  // The first press shows a row's steps or its rule, the second writes its
  // number; the last number is also checked.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review) return;
    const now = playRef.current;
    const hint = nextHint(d, now.typed, now.at, now.told);
    if (hint?.kind === "tell")
      return show({
        at: hint.at,
        over: true,
        told: [...now.told, hint.at],
      });
    if (hint) write(hint.digits, hint.at);
    if (rightOf(d, playRef.current.typed) === all) check();
  }, [hintKey]);

  /** A click: Enter then checks, as it does after typing. */
  const press = (act: () => void) => {
    // The pad has the focus only for those who go through it by keyboard.
    if (!document.activeElement?.closest(".bf-pad"))
      boardRef.current?.focus({ preventScroll: true });
    act();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const turn = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    const key = padKey(e.key, 9, true);
    if (!turn && key === null && e.key !== "Enter") return;
    e.preventDefault();
    // Enter belongs to whatever has the focus, so the board takes it.
    boardRef.current?.focus({ preventScroll: true });
    if (turn)
      show({
        at: Math.min(all - 1, Math.max(0, playRef.current.at + turn)),
        over: true,
      });
    else if (key !== null) enter(key);
    else if (!e.repeat) check();
  };

  const places = Math.max(...d.rows.map((row) => row.shown.length));
  const toldRule = told.includes(at) && ruleOf(d.rows[at]?.shown ?? []);

  return (
    <div
      class={shake ? "sequence anim-shake" : "sequence"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        ref={boardRef}
        class={solved ? "sequence__board is-solved" : "sequence__board"}
        data-state={review ? "review" : "play"}
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("sequence.board")}
        onKeyDown={onKeyDown}
      >
        {d.rows.map((row, i) => {
          const clue = told.includes(i) ? clueOf(row) : null;
          const rule = review
            ? ruleOf(row.shown)
            : clue && "rule" in clue
              ? clue.rule
              : undefined;
          return (
            <button
              key={i}
              type="button"
              class={
                over && i === at && typed[i] && !review && !solved
                  ? "sequence__row is-over"
                  : "sequence__row"
              }
              style={{ "--row": `${i}` }}
              tabIndex={-1}
              disabled={review}
              aria-pressed={!review && i === at}
              // The label replaces what is drawn inside, the rule as well.
              aria-label={`${t("sequence.row", {
                n: `${i + 1}`,
                list: row.shown.join(", "),
                typed: typed[i] || t("sequence.none"),
              })}${review && rule ? `. ${ruleText(rule, locale)}` : ""}`}
              onClick={() => press(() => show({ at: i, over: true }))}
            >
              <RowLine
                shown={row.shown}
                text={typed[i] ?? ""}
                places={places}
                bar
                steps={
                  !review && clue && "steps" in clue ? clue.steps : undefined
                }
              >
                {rule && ruleText(rule, locale)}
              </RowLine>
            </button>
          );
        })}
      </div>
      <span class="sr-only" aria-live="polite">
        {!review &&
          t("sequence.row", {
            n: `${at + 1}`,
            list: d.rows[at]?.shown.join(", ") ?? "",
            typed: typed[at] || t("sequence.none"),
          })}
        {!review && toldRule && ` ${ruleText(toldRule, locale)}`}
      </span>
      {!review && (
        <>
          <p class="sequence__right" role="status">
            {right !== null && (
              <span key={fails}>{rightText(right, all, locale)}</span>
            )}
          </p>
          <NumberPad
            n={9}
            zero
            onDigit={(n) => press(() => enter(n))}
            onErase={() => press(() => enter("erase"))}
            onCheck={() => press(check)}
          />
        </>
      )}
    </div>
  );
}
