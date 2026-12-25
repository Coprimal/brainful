import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { TILTS_ALL_ROUND } from "../../../core/iso.ts";
import {
  type CubesData,
  layersOf,
  type Row,
} from "../../../core/types/cubes-sim.ts";
import { IsoBoard } from "../../board/IsoBoard";
import { NumberPad } from "../../board/NumberPad";
import { padKey } from "../../board/pad.ts";
import { Rounds } from "../../board/Rounds";
import { nextOpen } from "../../board/round.ts";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  COUNTED,
  nextHint,
  put,
  reviewTyped,
  rightOf,
  roomOf,
  startOf,
  submissionOf,
  type Typed,
  type,
  WHOLE,
} from "./logic.ts";
import { Behind, InFront, wholeItems } from "./Shapes.tsx";
import { buildingText, layerText, questionOf } from "./words.ts";
import "./view.css";

addMessages({
  en: {
    "cubes.board":
      "Count the Cubes board. Digits type the number, Backspace erases, Enter checks, left and right change the question.",
    "cubes.number": "Your number",
    "cubes.none": "empty",
  },
  vi: {
    "cubes.board":
      "Bàn Đếm khối. Gõ chữ số để điền số, Backspace để xoá, Enter để kiểm tra, trái và phải để đổi câu.",
    "cubes.number": "Số của bạn",
    "cubes.none": "trống",
  },
});

type Play = {
  typed: Typed;
  /** The question shown. */
  at: number;
  /** It was just chosen or checked: the next digit writes over its number. */
  over: boolean;
  /** For each question how much hints have shown of its building. */
  stages: readonly number[];
  /** How many were right at the last check, until a number changes. */
  right: number | null;
  solved: boolean;
};
type Step = Pick<Play, "typed" | "at" | "over">;

const NOTHING: never[] = [];

export default function CubesView(props: ViewProps) {
  const { level, locale, mode, onSubmit, resetKey, undoKey, onCanUndo } = props;
  const { hintKey, submission } = props;
  const d = level.data as CubesData;
  const t = useT();
  const review = mode === "review";
  const room = useMemo(() => roomOf(d.rows), [d]);
  const fresh = (): Play => ({
    typed: review ? reviewTyped(d, submission) : startOf(d),
    at: 0,
    over: false,
    stages: d.rows.map(() => (review ? COUNTED : WHOLE)),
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
  const rootRef = useRef<HTMLDivElement>(null);

  const { typed, at, over, stages, right, solved } = play;
  const row = d.rows[at] as Row;
  const stage = stages[at] ?? WHOLE;
  const isWhole = stage === WHOLE;

  const show = (next: Partial<Play>) => {
    playRef.current = { ...playRef.current, ...next };
    setPlay(playRef.current);
    onCanUndo(!review && past.current.length > 0);
  };
  const go = (to: number) => {
    if (to !== playRef.current.at) show({ at: to, over: true });
  };
  /** One step that Undo takes back. */
  const write = (digits: string, to = playRef.current.at) => {
    const now = playRef.current;
    if (review || now.solved) return;
    if (now.typed[to] === digits) return show({ at: to, over: false });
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
    const open = nextOpen(
      now.typed.map((n) => n !== ""),
      now.at,
    );
    if (open !== null) return go(open);
    const round = submissionOf(now.typed);
    if (!round) return;
    if (onSubmit(round).ok) return show({ solved: true, right: null });
    show({ right: rightOf(d, now.typed), over: true });
    setFails((f) => f + 1);
    setShake(true);
  };

  useEffect(() => {
    if (!review) return;
    // Just solved: the buildings stay as they are.
    const isSolved = playRef.current.solved;
    show({
      typed: reviewTyped(d, submission),
      right: null,
      ...(isSolved ? {} : { stages: d.rows.map(() => COUNTED) }),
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
    const last = past.current.pop();
    if (!review && last) show({ ...last, right: null });
  }, [undoKey]);

  // The first press takes the building apart, the second counts its layers, the
  // third writes the number; the last number is also checked.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review) return;
    const now = playRef.current;
    const hint = nextHint(d, now.typed, now.at, now.stages);
    if (hint?.kind === "show")
      return show({
        at: hint.at,
        over: true,
        stages: now.stages.map((s, i) => (i === hint.at ? hint.stage : s)),
      });
    if (hint) write(hint.digits, hint.at);
    if (rightOf(d, playRef.current.typed) === d.rows.length) check();
  }, [hintKey]);

  /** Enter belongs to whatever has the focus, so the board takes it. */
  const focusBoard = () =>
    rootRef.current
      ?.querySelector<SVGElement>(".iso__board")
      ?.focus({ preventScroll: true });
  const press = (act: () => void) => {
    // The pad has the focus only for those who go through it by keyboard.
    if (!document.activeElement?.closest(".bf-pad")) focusBoard();
    act();
  };

  const onKey = (e: KeyboardEvent) => {
    const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const key = padKey(e.key, 9, true);
    if (!turn && key === null && e.key !== "Enter") return;
    e.preventDefault();
    focusBoard();
    if (turn)
      go(Math.min(d.rows.length - 1, Math.max(0, playRef.current.at + turn)));
    else if (key !== null) enter(key);
    else if (!e.repeat) check();
  };

  const question = questionOf(row)[locale];
  const mine = typed[at] ?? "";
  const layers = isWhole
    ? ""
    : layersOf(row)
        .map((n, z) => layerText(z, stage >= COUNTED ? n : null, locale))
        .join(". ");
  const isOver = over && mine !== "" && !review && !solved;

  return (
    <div
      ref={rootRef}
      class={shake ? "cubes anim-shake" : "cubes"}
      data-state={review || solved ? "review" : "play"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Rounds
        answered={typed.map((n) => n !== "")}
        at={at}
        onGo={go}
        right={right}
        fails={fails}
        review={review || solved}
      />
      <p class="cubes__question">{question}</p>
      <IsoBoard
        {...room}
        items={isWhole ? wholeItems(row, room) : NOTHING}
        tilts={TILTS_ALL_ROUND}
        name={t("cubes.board")}
        resetKey={resetKey}
        say={`${at + 1}. ${question} ${buildingText(row, locale)} ${layers}`}
        review={review}
        onKey={onKey}
        back={(view) => (
          <Behind row={row} room={room} view={view} stage={stage} />
        )}
        over={(view) => (
          <InFront
            key={at}
            row={row}
            room={room}
            view={view}
            stage={stage}
            text={(z, n) => layerText(z, n, locale)}
          />
        )}
      >
        <div class="cubes__side">
          {/* On its own: a digit does not read the whole building out again */}
          <span class="sr-only" aria-live="polite">
            {`${t("cubes.number")}: ${mine || t("cubes.none")}`}
          </span>
          <div class="cubes__box" aria-hidden="true">
            <span class={isOver ? "is-over" : undefined}>{mine}</span>
          </div>
          {!review && (
            <NumberPad
              n={9}
              zero
              onDigit={(n) => press(() => enter(n))}
              onErase={() => press(() => enter("erase"))}
              onCheck={() => press(check)}
            />
          )}
        </div>
      </IsoBoard>
    </div>
  );
}
