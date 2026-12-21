import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { BlocksData, Rect } from "../../../core/types/blocks-sim.ts";
import { Grid as Board, type CellAttrs } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import { useBoardPointer } from "../../board/pointer";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  type Block,
  blockAt,
  type Cell,
  complete,
  inRect,
  nextHint,
  place,
  reasons,
  rectOf,
  rectsOf,
  regionMap,
  removeAt,
  reviewBlocks,
  sameRect,
} from "./logic.ts";
import { AreaBadge, ClueDisc } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "blocks.board": "Blocks board",
    "blocks.cell": "Row {row}, column {col}",
    "blocks.clue": "number {n}",
    "blocks.free": "not in a block",
    "blocks.in": "in a block of {n} cells",
    "blocks.clash": "breaks a rule",
    "blocks.anchor": "first corner",
  },
  vi: {
    "blocks.board": "Bàn Khối",
    "blocks.cell": "Hàng {row}, cột {col}",
    "blocks.clue": "số {n}",
    "blocks.free": "chưa thuộc khối nào",
    "blocks.in": "trong một khối {n} ô",
    "blocks.clash": "phạm luật",
    "blocks.anchor": "góc thứ nhất",
  },
});

type Blocks = readonly Block[];
// A counter for keyed one-shot animations (settle, hint ring).
type Shot = Rect & { n: number };
/** A pointer gesture: pressed on `a`, now on `b`; `moved` once it entered
 * another cell (else its release is a tap). */
type Press = { a: Cell; b: Cell; moved: boolean; n: number };
/** The live outline: corners a and b; `n` keys one gesture. */
type Live = { a: Cell; b: Cell; n: number };

export default function BlocksView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as BlocksData;
  const { w, h } = data;
  const t = useT();
  const review = mode === "review";
  const [blocks, setBlocks] = useState<Blocks>(() =>
    review ? reviewBlocks(data, props.submission) : [],
  );
  const blocksRef = useRef<Blocks>(blocks);
  const history = useRef<Blocks[]>([]);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  // The last block put down (settles in) and the last hint (a ring pulses once).
  const [placed, setPlaced] = useState<Shot | null>(null);
  const [hinted, setHinted] = useState<Shot | null>(null);
  // A pointer drag's outline, and the keyboard's first corner.
  const [drag, setDrag] = useState<Live | null>(null);
  const [anchor, setAnchorState] = useState<Cell | null>(null);
  const anchorRef = useRef<Cell | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const show = (next: Blocks) => {
    blocksRef.current = next;
    setBlocks(next);
  };
  const markSolved = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };
  const setAnchor = (c: Cell | null) => {
    anchorRef.current = c;
    setAnchorState(c);
  };

  /** Shows `next` as one undoable step; a full, rule-keeping board submits. */
  const commit = (next: Blocks, shot: { placed?: Rect; hint?: Rect }) => {
    const prev = blocksRef.current;
    if (next === prev) return;
    history.current.push(prev);
    show(next);
    const k = ++count.current;
    setPlaced(shot.placed ? { ...shot.placed, n: k } : null);
    setHinted(shot.hint ? { ...shot.hint, n: k } : null);
    // A board with a red block waits (no shake mid-play).
    if (!complete(data, next)) return;
    if (onSubmit({ rects: rectsOf(next) }).ok) markSolved(true);
    else setShake(true);
  };

  /** Puts block r down; the blocks it overlaps go. */
  const draw = (r: Rect, hint = false) => {
    if (review || solvedRef.current) return;
    if (blocksRef.current.some((b) => sameRect(b, r))) return;
    commit(place(blocksRef.current, r), {
      placed: r,
      hint: hint ? r : undefined,
    });
  };

  /** Takes away the block on cell (x, y), if any. */
  const erase = (x: number, y: number, hint = false) => {
    if (review || solvedRef.current) return;
    const hit = blockAt(blocksRef.current, x, y);
    if (!hit) return;
    commit(removeAt(blocksRef.current, x, y), { hint: hint ? hit : undefined });
  };

  /** A tap: a block there goes, an empty cell gets a 1 x 1 block. */
  const tap = (c: Cell) => {
    if (blockAt(blocksRef.current, c.x, c.y)) erase(c.x, c.y);
    else draw(rectOf(c, c));
  };

  const undo = () => {
    if (review) return;
    const prev = history.current.pop();
    if (!prev) return;
    show(prev);
    setPlaced(null);
    setHinted(null);
    setAnchor(null);
  };

  // Review shows the solved blocks with no input; leaving it for play never happens.
  useEffect(() => {
    if (review) show(reviewBlocks(data, props.submission));
  }, [review, data, props.submission]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    history.current = [];
    show([]);
    setShake(false);
    markSolved(false);
    setPlaced(null);
    setHinted(null);
    setDrag(null);
    setAnchor(null);
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press removes a wrong block or places one of the solution.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solvedRef.current) return;
    setAnchor(null);
    const hnt = nextHint(data, blocksRef.current);
    if (hnt?.kind === "remove") erase(hnt.rect.x, hnt.rect.y, true);
    else if (hnt) draw(hnt.rect, true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [blocks, review, onCanUndo]);

  const regions = useMemo(() => regionMap(data, blocks), [data, blocks]);
  const broken = reasons(data, blocks);

  const focusCell = (x: number, y: number) => {
    // The roving focus follows, so the arrows go on from the tapped cell.
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${x}"][data-y="${y}"]`)
      ?.focus({ preventScroll: true });
  };

  // A press on an empty cell shows a 1 x 1 outline at once; a press on a
  // block shows one only once it drags on. Release: a drag places its
  // rectangle, a tap (it never entered another cell) takes the block away or
  // places a 1 x 1 block.
  const press = useRef<Press | null>(null);
  const gestures = useRef(0);
  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    onDown: (c) => {
      setAnchor(null);
      focusCell(c.x, c.y);
      press.current = null;
      setDrag(null);
      if (solvedRef.current) return;
      const n = ++gestures.current;
      press.current = { a: c, b: c, moved: false, n };
      if (!blockAt(blocksRef.current, c.x, c.y)) setDrag({ a: c, b: c, n });
    },
    onEnter: (c, kind) => {
      const p = press.current;
      if (!p) return;
      p.b = c;
      p.moved = true;
      setDrag({ a: p.a, b: c, n: p.n });
      tick(kind);
    },
    onUp: () => {
      const p = press.current;
      press.current = null;
      setDrag(null);
      if (!p) return;
      if (p.moved) draw(rectOf(p.a, p.b));
      else tap(p.a);
    },
  });

  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const parts = [
        t("blocks.cell", { row: String(y + 1), col: String(x + 1) }),
      ];
      const clue = data.clues.find((c) => c.x === x && c.y === y);
      if (clue) parts.push(t("blocks.clue", { n: String(clue.n) }));
      const i = blocks.findIndex((b) => inRect(b, x, y));
      const b = blocks[i];
      if (b) parts.push(t("blocks.in", { n: String(b.w * b.h) }));
      else parts.push(t("blocks.free"));
      if (broken[i]) parts.push(t("blocks.clash"));
      if (anchor?.x === x && anchor.y === y) parts.push(t("blocks.anchor"));
      return parts.join(", ");
    },
    // Space or Enter: the first corner, then the second places the block.
    onActivate: (c) => {
      if (solvedRef.current) return;
      const a = anchorRef.current;
      if (!a) {
        setAnchor(c);
        return;
      }
      setAnchor(null);
      draw(rectOf(a, c));
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    const { x, y } = keys.focus;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      setAnchor(null);
      erase(x, y);
      return;
    }
    if (e.key === "Escape") {
      if (!anchorRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      setAnchor(null);
      return;
    }
    keys.onKeyDown(e);
  };

  // The rectangle being drawn: the pointer's, else the keyboard's from its
  // first corner to the focused cell.
  const live: Live | null =
    drag ?? (anchor && !review ? { a: anchor, b: keys.focus, n: -1 } : null);
  const liveRect = live ? rectOf(live.a, live.b) : null;

  const renderCell = (x: number, y: number) => {
    const clue = data.clues.find((c) => c.x === x && c.y === y);
    const atAnchor = live && liveRect && live.a.x === x && live.a.y === y;
    if (!clue && !atAnchor) return null;
    return (
      <>
        {clue && (
          <g
            class={solved ? "blocks__clue is-solved" : "blocks__clue"}
            style={{ "--i": String(x + y) }}
          >
            <ClueDisc n={clue.n} />
          </g>
        )}
        {atAnchor && (
          <AreaBadge
            n={liveRect.w * liveRect.h}
            right={live.a.x !== liveRect.x}
            down={live.a.y !== liveRect.y}
          />
        )}
      </>
    );
  };

  const cellProps = (x: number, y: number): CellAttrs =>
    ({
      ...keys.cellProps(x, y),
      "data-anchor": anchor?.x === x && anchor.y === y ? "" : undefined,
    }) as CellAttrs;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "blocks anim-shake" : "blocks"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Board
        w={w}
        h={h}
        label={t("blocks.board")}
        rootRef={rootRef}
        regions={regions}
        regionTints
        renderCell={renderCell}
        cellProps={review ? undefined : cellProps}
      >
        {placed && !review && (
          <rect
            key={placed.n}
            class="blocks__settle"
            x={placed.x}
            y={placed.y}
            width={placed.w}
            height={placed.h}
          />
        )}
        {blocks.map((b, i) =>
          broken[i] ? (
            <rect
              key={`e${b.x},${b.y},${b.w},${b.h}`}
              class="blocks__err"
              x={b.x + 0.06}
              y={b.y + 0.06}
              width={b.w - 0.12}
              height={b.h - 0.12}
              rx={0.12}
            />
          ) : null,
        )}
        {live && liveRect && (
          <rect
            key={live.n}
            class="blocks__live"
            width={1}
            height={1}
            vector-effect="non-scaling-stroke"
            style={{
              transform: `translate(${liveRect.x}px, ${liveRect.y}px) scale(${liveRect.w}, ${liveRect.h})`,
            }}
          />
        )}
        {hinted && !review && (
          <rect
            key={hinted.n}
            class="blocks__hint"
            x={hinted.x + 0.08}
            y={hinted.y + 0.08}
            width={hinted.w - 0.16}
            height={hinted.h - 0.16}
            rx={0.16}
          />
        )}
      </Board>
    </div>
  );
}
