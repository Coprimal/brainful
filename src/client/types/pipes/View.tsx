import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  check,
  flow,
  type PipesData,
  SIDES,
  sourceOf,
} from "../../../core/types/pipes-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { useBoardKeys } from "../../board/keys";
import { type Cell, useBoardPointer } from "../../board/pointer";
import { boardSize } from "../../board/size";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  addTurn,
  boardOf,
  createHints,
  inletOf,
  leaksOf,
  quarters,
  reviewTurns,
  startOf,
  submissionOf,
  type Turn,
} from "./logic.ts";
import { Leak, Pipe, Source } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "pipes.board": "Pipes board",
    "pipes.cell": "Row {row}, column {col}, open {sides}",
    "pipes.side0": "up",
    "pipes.side1": "right",
    "pipes.side2": "down",
    "pipes.side3": "left",
    "pipes.source": "source",
    "pipes.wet": "has water",
    "pipes.dry": "dry",
    "pipes.leak": "leaks",
    "pipes.count": "{n} of {total} tiles have water",
  },
  vi: {
    "pipes.board": "Bàn Đường ống",
    "pipes.cell": "Hàng {row}, cột {col}, mở phía {sides}",
    "pipes.side0": "trên",
    "pipes.side1": "phải",
    "pipes.side2": "dưới",
    "pipes.side3": "trái",
    "pipes.source": "nguồn nước",
    "pipes.wet": "có nước",
    "pipes.dry": "chưa có nước",
    "pipes.leak": "bị rò",
    "pipes.count": "{n} trên {total} ô có nước",
  },
});

/** Water spreads this fast from the tile last turned (ms per tile, at most). */
const SPREAD_MS = 25;
const SPREAD_MAX_MS = 300;

export default function PipesView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as PipesData;
  const start = useMemo(() => startOf(data), [data]);
  const source = sourceOf(data);
  const { w, h } = start;
  const t = useT();
  const review = mode === "review";
  const [turns, setTurns] = useState<readonly Turn[]>(() =>
    review ? reviewTurns(data, props.submission) : [],
  );
  const turnsRef = useRef(turns);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [pressed, setPressed] = useState<number | null>(null);
  // The tile a hint turned, ringed until the next turn; `n` pulses it anew.
  const [hinted, setHinted] = useState<{ i: number; n: number } | null>(null);
  const count = useRef(0);
  // A new round draws the tiles afresh: they don't spin all the way back.
  const [round, setRound] = useState(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const show = (next: readonly Turn[]) => {
    turnsRef.current = next;
    setTurns(next);
    setHinted(null);
  };
  const markSolved = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };

  /** Shows a longer play, and hands it in once the water is everywhere. */
  const play = (next: readonly Turn[]) => {
    show(next);
    const done = submissionOf(boardOf(start, next));
    if (!check(data, done.rows).ok) return;
    if (onSubmit(done).ok) markSolved(true);
    else setShake(true);
  };

  const turnCell = (i: number) => {
    if (review || solvedRef.current) return;
    const next = addTurn(start, turnsRef.current, i);
    if (next !== turnsRef.current) play(next);
  };

  const undo = () => {
    if (review || turnsRef.current.length === 0) return;
    show(turnsRef.current.slice(0, -1));
  };

  // Review shows the solved board with no input. A board just solved here is
  // that board already; another one is drawn afresh, like after a reset.
  useEffect(() => {
    if (!review || solvedRef.current) return;
    show(reviewTurns(data, props.submission));
    setRound((r) => r + 1);
  }, [review, data, props.submission]); // eslint-disable-line

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    show([]);
    setRound((r) => r + 1);
    setShake(false);
    setPressed(null);
    markSolved(false);
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press turns one wrong tile, the nearest to the source, right.
  const hints = useMemo(() => createHints(data), [data]);
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solvedRef.current) return;
    const turn = hints.next(boardOf(start, turnsRef.current));
    if (!turn) return;
    play([...turnsRef.current, turn]);
    setHinted({ i: turn.i, n: ++count.current });
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && turns.length > 0);
  }, [turns, review, onCanUndo]);

  const { board, spun, depth } = useMemo(() => {
    const b = boardOf(start, turns);
    return { board: b, spun: quarters(start, turns), depth: flow(b, source) };
  }, [start, source, turns]);
  // Water that a turn lets through runs on from that tile.
  const from = Math.max(0, depth[turns.at(-1)?.i ?? source] ?? 0);

  const focusCell = (c: Cell) => {
    // The roving focus follows, so the arrows go on from the tapped cell.
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${c.x}"][data-y="${c.y}"]`)
      ?.focus({ preventScroll: true });
  };

  // A tap is a press and a release on the same tile; sliding off cancels it.
  const press = useRef<Cell | null>(null);
  const drop = () => {
    press.current = null;
    setPressed(null);
  };
  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    onDown: (c) => {
      focusCell(c);
      if (solvedRef.current) return;
      press.current = c;
      setPressed(c.y * w + c.x);
    },
    onEnter: drop,
    onTrack: (pt) => {
      const c = press.current;
      if (c && (Math.floor(pt.x) !== c.x || Math.floor(pt.y) !== c.y)) drop();
    },
    onUp: () => {
      const c = press.current;
      drop();
      if (c) turnCell(c.y * w + c.x);
    },
  });

  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const i = y * w + x;
      const sides = SIDES.filter((k) => (board.tiles[i] ?? 0) & (1 << k));
      return [
        t("pipes.cell", {
          row: String(y + 1),
          col: String(x + 1),
          sides: sides.map((k) => t(`pipes.side${k}`)).join(", "),
        }),
        ...(i === source ? [t("pipes.source")] : []),
        t(depth[i] === -1 ? "pipes.dry" : "pipes.wet"),
        ...(leaksOf(board, depth, i).length > 0 ? [t("pipes.leak")] : []),
      ].join(", ");
    },
    onActivate: (c) => turnCell(c.y * w + c.x),
    onUndo: undo,
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    keys.onKeyDown(e);
  };

  const renderCell = (x: number, y: number) => {
    const i = y * w + x;
    const d = depth[i] ?? -1;
    const wait = Math.min(Math.max(0, d - from) * SPREAD_MS, SPREAD_MAX_MS);
    // The pipe is drawn as it was at the start, inside its turned group.
    const q = spun[i] ?? 0;
    const inlet = inletOf(board, depth, i);
    let cls = "pipes__tile";
    if (pressed === i) cls += " is-pressed";
    if (solved) cls += " is-solved";
    return (
      <>
        <g
          key={round}
          class={cls}
          style={{ "--i": String(d), "--wait": `${wait}ms` }}
        >
          <g class="pipes__turn" style={{ transform: `rotate(${q * 90}deg)` }}>
            <Pipe
              tile={start.tiles[i] ?? 1}
              wet={d >= 0}
              inlet={inlet < 0 ? -1 : (((inlet - q) % 4) + 4) % 4}
            />
          </g>
          {i === source && <Source />}
        </g>
        {/* Keyed by the turns, so a dot fades in where its end now is */}
        {leaksOf(board, depth, i).map((k) => (
          <g key={`${k},${spun[i]}`} class="pipes__leak">
            <Leak k={k} />
          </g>
        ))}
        {hinted?.i === i && !review && (
          <rect
            key={hinted.n}
            class="pipes__hint"
            x={0.06}
            y={0.06}
            width={0.88}
            height={0.88}
            rx={0.16}
          />
        )}
      </>
    );
  };

  const { cell } = boardSize(w, h, Number.POSITIVE_INFINITY);
  const wet = depth.filter((d) => d >= 0).length;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "pipes anim-shake" : "pipes"}
      data-state={review ? "review" : "play"}
      style={{ "--pipes-board-w": `${Math.round((w + 0.1) * cell)}px` }}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Grid
        w={w}
        h={h}
        label={t("pipes.board")}
        rootRef={rootRef}
        renderCell={renderCell}
        cellProps={
          review ? undefined : (x, y) => keys.cellProps(x, y) as CellAttrs
        }
      />
      <span class="sr-only" aria-live="polite">
        {t("pipes.count", { n: String(wet), total: String(w * h) })}
      </span>
    </div>
  );
}
