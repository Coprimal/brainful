import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { tokensOf } from "../../../core/types/answer-sim.ts";
import { NumberPad } from "../../board/NumberPad";
import { padKey } from "../../board/pad.ts";
import { BOARD_MAX, GRID_PAD } from "../../board/size";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  type AnswerData,
  FIELD,
  layoutOf,
  nextHint,
  reviewDigits,
  shapesOf,
  type,
} from "./logic.ts";
import { Lines } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "answer.board":
      "Mystery Number board. Type the missing number, Enter checks it; Backspace erases.",
    "answer.typed": "Your number: {n}",
    "answer.none": "empty",
    "answer.wrong": "Not the right number.",
    "answer.A": "circle",
    "answer.B": "square",
    "answer.C": "triangle",
    "answer.D": "diamond",
    "answer.E": "star",
    "answer.F": "hexagon",
    "answer.+": "plus",
    "answer.-": "minus",
    "answer.×": "times",
    "answer.÷": "divided by",
    "answer.=": "equals",
    "answer.?": "what",
  },
  vi: {
    "answer.board":
      "Bàn Số bí ẩn. Gõ số còn thiếu, Enter để kiểm tra; Backspace để xoá.",
    "answer.typed": "Số của bạn: {n}",
    "answer.none": "trống",
    "answer.wrong": "Chưa đúng số.",
    "answer.A": "hình tròn",
    "answer.B": "hình vuông",
    "answer.C": "hình tam giác",
    "answer.D": "hình thoi",
    "answer.E": "ngôi sao",
    "answer.F": "hình lục giác",
    "answer.+": "cộng",
    "answer.-": "trừ",
    "answer.×": "nhân",
    "answer.÷": "chia",
    "answer.=": "bằng",
    "answer.?": "bao nhiêu",
  },
});

/** One board unit (px): a shape is about 33 px across. */
const UNIT = 46;

const NAMED = /^[A-F+\-×÷=?]$/;

export default function AnswerView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const d = level.data as AnswerData;
  const t = useT();
  const review = mode === "review";
  const layout = useMemo(() => layoutOf(d.lines), [d]);
  const shapes = useMemo(() => shapesOf(d), [d]);
  const [digits, setDigits] = useState("");
  const digitsRef = useRef(digits);
  const past = useRef<string[]>([]);
  /** How many shapes the hints have given away. */
  const [shown, setShown] = useState(0);
  const [wrong, setWrong] = useState(false);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);

  const show = (next: string) => {
    digitsRef.current = next;
    setDigits(next);
    setWrong(false);
  };
  /** One step that Undo takes back. */
  const write = (next: string) => {
    if (review || next === digitsRef.current) return;
    past.current.push(digitsRef.current);
    show(next);
  };
  const check = () => {
    if (review || !digitsRef.current) return;
    if (onSubmit({ answer: digitsRef.current }).ok) setSolved(true);
    else {
      setWrong(true);
      setShake(true);
    }
  };

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    past.current = [];
    show("");
    setShown(0);
    setSolved(false);
  }, [resetKey]);

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    const last = past.current.pop();
    if (!review && last !== undefined) show(last);
  }, [undoKey]);

  // Each Hint press gives one shape's number, then one digit; the last digit
  // is also checked.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review) return;
    const hint = nextHint(d, shapes, shown, digitsRef.current);
    if ("shape" in hint) return setShown(shown + 1);
    write(hint.digits);
    if (hint.digits === d.answer) check();
  }, [hintKey]);

  useEffect(() => {
    onCanUndo(!review && past.current.length > 0);
  }, [digits, review, onCanUndo]);

  /** A click on the pad: Enter then checks, as it does after typing. */
  const press = (act: () => void) => {
    // The pad has the focus only for those who go through it by keyboard.
    if (!document.activeElement?.closest(".bf-pad"))
      boardRef.current?.focus({ preventScroll: true });
    act();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const key = padKey(e.key, 9, true);
    if (key === null && e.key !== "Enter") return;
    e.preventDefault();
    // Enter belongs to whatever has the focus, so the board takes it.
    boardRef.current?.focus({ preventScroll: true });
    if (key === null) {
      if (!e.repeat) check();
    } else if (key === "erase") write(digitsRef.current.slice(0, -1));
    else write(type(digitsRef.current, key));
  };

  const isWrong = wrong && !review;
  const text = review ? reviewDigits(d, props.submission) : digits;
  const [bw, bh] = [layout.w + 2 * GRID_PAD, layout.h + 2 * GRID_PAD];
  const numbers = new Map(review ? shapes : shapes.slice(0, shown));
  const say = (line: string) =>
    tokensOf(line)
      .map((token) => {
        if (!NAMED.test(token)) return token;
        const n = numbers.get(token);
        return t(`answer.${token}`) + (n === undefined ? "" : ` (${n})`);
      })
      .join(" ");

  return (
    <div
      class={shake ? "answer anim-shake" : "answer"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        ref={boardRef}
        class="answer__board"
        style={{ width: `${Math.min(BOARD_MAX, Math.round(bw * UNIT))}px` }}
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("answer.board")}
        onKeyDown={onKeyDown}
      >
        <svg
          class={
            solved ? "bf-grid answer__svg is-solved" : "bf-grid answer__svg"
          }
          viewBox={`${-GRID_PAD} ${-GRID_PAD} ${bw} ${bh}`}
          style={{ aspectRatio: `${bw} / ${bh}` }}
          aria-hidden="true"
        >
          <Lines l={layout} numbers={numbers}>
            <g class={isWrong ? "answer__field is-wrong" : "answer__field"}>
              <rect
                x={-FIELD / 2}
                y={-0.43}
                width={FIELD}
                height={0.86}
                rx={0.16}
              />
              <text
                class={text ? undefined : "is-empty"}
                y={0.02}
                font-size={text.length > 4 ? 0.44 : 0.6}
              >
                {text || "?"}
              </text>
            </g>
          </Lines>
        </svg>
      </div>
      <ul class="sr-only">
        {d.lines.map((line) => (
          <li key={line}>{say(line)}</li>
        ))}
      </ul>
      <span class="sr-only" aria-live="polite">
        {t("answer.typed", { n: text || t("answer.none") })}
        {isWrong && ` ${t("answer.wrong")}`}
      </span>
      {!review && (
        <NumberPad
          n={9}
          zero
          onDigit={(n) => press(() => write(type(digitsRef.current, n)))}
          onErase={() => press(() => write(digitsRef.current.slice(0, -1)))}
          onCheck={() => press(check)}
        />
      )}
    </div>
  );
}
