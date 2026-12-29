import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { RecallData } from "../../../core/types/recall-sim.ts";
import { tapsOf } from "../../../core/types/recall-sim.ts";
import { Grid } from "../../board/Grid";
import { useBoardKeys } from "../../board/keys";
import { useBoardPointer } from "../../board/pointer";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  again,
  hasMoves,
  isSolved,
  litOf,
  nextOf,
  orderOf,
  otherWay,
  resumed,
  START,
  solvedOn,
  tapped,
  ticked,
  turnedTo,
  WAYS,
  waitOf,
} from "./logic.ts";
import { Cross, Tile } from "./Tile.tsx";
import "./view.css";

addMessages({
  en: {
    "recall.board": "Flashback board",
    "recall.cell": "Row {row}, column {col}",
    "recall.round": "Round {n} of {all}",
    "recall.watch": "Watch",
    "recall.turn": "Your turn",
    "recall.right": "Right!",
    "recall.wrong": "Not that one. Watch again.",
    "recall.order": "The last round, in order",
    "recall.wait": "Watch first. A hint can help when it is your turn.",
  },
  vi: {
    "recall.board": "Bàn Nhớ thứ tự",
    "recall.cell": "Hàng {row}, cột {col}",
    "recall.round": "Vòng {n} trên {all}",
    "recall.watch": "Hãy xem",
    "recall.turn": "Đến lượt bạn",
    "recall.right": "Đúng rồi!",
    "recall.wrong": "Chưa đúng ô. Hãy xem lại.",
    "recall.order": "Vòng cuối, theo thứ tự",
    "recall.wait": "Hãy xem trước đã. Đến lượt bạn thì mới gợi ý được.",
  },
});

/** The widest a square and the board get, in px. */
const CELL = 64;
const BOARD = 340;
/** How long a tapped square stays lit. */
const TAPPED_MS = 260;

/** The tab is in the background. */
function useHidden(): boolean {
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return hidden;
}

export default function RecallView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const { onHintIdle } = props;
  const d = level.data as RecallData;
  const { size } = d;
  const t = useT();
  const review = mode === "review";
  const [own, setPlay] = useState(START);
  const playRef = useRef(own);
  const play = useMemo(() => (review ? solvedOn(d) : own), [review, d, own]);
  // A new try is turned another way, so it is not the last one from memory.
  const [way, setWay] = useState(() =>
    review ? 0 : Math.floor(Math.random() * WAYS),
  );
  /** Where each square of the level is on the board, and back. */
  const place = useMemo(() => turnedTo(size, way), [size, way]);
  const squareAt = (x: number, y: number) => place.indexOf(y * size + x);
  /** The square just tapped: lit for a moment. */
  const [flash, setFlash] = useState<{ square: number } | null>(null);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const show = (next: typeof own) => {
    playRef.current = next;
    setPlay(next);
  };

  // The show goes on by itself, unless nobody can see it: then it stops and
  // starts over from its first square.
  const hidden = useHidden();
  const still = review || props.paused || hidden;
  useEffect(() => {
    if (still) show(resumed(playRef.current));
  }, [still]);
  useEffect(() => {
    const ms = still ? null : waitOf(own);
    if (ms === null) return;
    const timer = setTimeout(() => show(ticked(d, playRef.current)), ms);
    return () => clearTimeout(timer);
  }, [own, still, d]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), TAPPED_MS);
    return () => clearTimeout(timer);
  }, [flash]);

  const tap = (square: number) => {
    if (review) return;
    const before = playRef.current;
    const next = tapped(d, before, square);
    if (next === before) return;
    show(next);
    if (next.phase !== "wrong") setFlash({ square });
    // Only right taps are kept, so they are the level's own.
    if (isSolved(d, next)) onSubmit({ taps: tapsOf(d) });
  };

  const undo = () => {
    if (review || !hasMoves(playRef.current)) return;
    setFlash(null);
    show(again(playRef.current));
  };

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    setFlash(null);
    setWay((w) => otherWay(w));
    show(START);
  }, [resetKey]);

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]);

  /** What the shell was told: a hint it gave for nothing taps nothing. */
  const toldIdle = useRef(true);
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review) return;
    const next = nextOf(d, playRef.current);
    if (next === null || toldIdle.current) toast(t("recall.wait"));
    else tap(next);
  }, [hintKey]);

  useEffect(() => {
    onCanUndo(!review && hasMoves(own));
  }, [own, review, onCanUndo]);

  // A hint taps the next square: there is none while the board shows.
  const idle = !review && own.phase !== "turn";
  useEffect(() => {
    toldIdle.current = idle;
    onHintIdle(idle);
  }, [idle, onHintIdle]);

  useBoardPointer(rootRef, {
    cols: size,
    rows: size,
    enabled: !review,
    everyFinger: true, // two thumbs, one after the other
    // On the press: a quick player does not wait for the release.
    onDown: (c) => {
      rootRef.current
        ?.querySelector<SVGElement>(`[data-x="${c.x}"][data-y="${c.y}"]`)
        ?.focus({ preventScroll: true });
      tap(squareAt(c.x, c.y));
    },
  });

  const order = orderOf(d, play);
  const lit = litOf(d, play);
  const cellName = (x: number, y: number) =>
    t("recall.cell", { row: `${y + 1}`, col: `${x + 1}` });
  const keys = useBoardKeys({
    cols: size,
    rows: size,
    label: cellName,
    onActivate: (c) => tap(squareAt(c.x, c.y)),
    onUndo: undo,
  });
  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    // A held key would tap its square twice.
    if (e.repeat && (e.key === "Enter" || e.key === " "))
      return e.preventDefault();
    keys.onKeyDown(e);
  };

  const renderCell = (x: number, y: number) => {
    const square = squareAt(x, y);
    const n = order.indexOf(square);
    if (review)
      return (
        <>
          <Tile class={n < 0 ? "" : "is-lit"} />
          {n >= 0 && (
            <text class="recall__no" x={0.5} y={0.5}>
              {n + 1}
            </text>
          )}
        </>
      );
    const wrong = play.wrong === square;
    const on = wrong || lit === square || flash?.square === square;
    return (
      <>
        <Tile class={`${on ? "is-lit" : ""} ${wrong ? "is-wrong" : ""}`} />
        {wrong && <Cross />}
      </>
    );
  };

  const mine = !review && play.phase === "turn";
  const line = review
    ? "recall.order"
    : play.phase === "show"
      ? "recall.watch"
      : (`recall.${play.phase}` as const);
  const nameOf = (square: number) => {
    const at = place[square] ?? 0;
    return cellName(at % size, Math.floor(at / size));
  };
  // Read aloud: each square once, also through the dark moment after it.
  const heard =
    play.phase === "show" && play.step > 0
      ? order[Math.floor((play.step - 1) / 2)]
      : undefined;
  const said = review
    ? `${t(line)}: ${order.map(nameOf).join("; ")}`
    : heard === undefined
      ? t(line)
      : nameOf(heard);
  const cell = Math.min(CELL, Math.floor(BOARD / size));

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class="recall"
      style={`--recall-w:${cell * size}px`}
      onKeyDown={onKeyDown}
    >
      <div class="recall__top" dir="auto">
        <span class="recall__round">
          {t("recall.round", {
            n: `${play.round + 1}`,
            all: `${d.rounds.length}`,
          })}
        </span>
        <span class="recall__dots" aria-hidden="true">
          {order.map((square, i) => (
            <i key={square} class={i < play.taps.length ? "is-on" : ""} />
          ))}
        </span>
      </div>
      <div
        class={`recall__board ${play.phase === "wrong" ? "anim-shake" : ""}`}
      >
        <Grid
          w={size}
          h={size}
          class={mine ? "is-turn" : ""}
          cellMax={cell}
          label={t("recall.board")}
          rootRef={rootRef}
          cellProps={review ? undefined : keys.cellProps}
          renderCell={renderCell}
        />
      </div>
      <p
        class={`recall__line ${mine ? "is-mine" : ""} ${play.phase === "wrong" ? "is-wrong" : ""}`}
        aria-hidden="true"
      >
        {t(line)}
      </p>
      <span class="sr-only" aria-live="polite">
        {said}
      </span>
    </div>
  );
}
