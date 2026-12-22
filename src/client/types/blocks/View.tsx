import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  inRect,
  type Rect,
  rectOf,
  rectsOf,
  sameRect,
} from "../../../core/rect.ts";
import type { BlocksData } from "../../../core/types/blocks-sim.ts";
import { Grid as Board, type CellAttrs } from "../../board/Grid";
import { LiveRect, useRectDraw } from "../../board/rects";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  type Block,
  blockAt,
  complete,
  nextHint,
  place,
  reasons,
  regionMap,
  removeAt,
  reviewBlocks,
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

  const undo = () => {
    if (review) return;
    const prev = history.current.pop();
    if (!prev) return;
    show(prev);
    setPlaced(null);
    setHinted(null);
    drop();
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
    drop();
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
    drop();
    const hnt = nextHint(data, blocksRef.current);
    if (hnt?.kind === "remove") erase(hnt.rect.x, hnt.rect.y, true);
    else if (hnt) draw(hnt.rect, true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [blocks, review, onCanUndo]);

  const regions = useMemo(() => regionMap(data, blocks), [data, blocks]);
  const broken = reasons(data, blocks);

  // A press on an empty cell shows a 1 x 1 outline at once; a press on a
  // block shows one only once it drags on. A tap takes the block there away,
  // or puts a 1 x 1 block down.
  const { live, drop, focus, cellProps, ...input } = useRectDraw(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    open: () => !solvedRef.current,
    waits: (c) => !!blockAt(blocksRef.current, c.x, c.y),
    onRect: draw,
    onTap: (c) => {
      if (blockAt(blocksRef.current, c.x, c.y)) erase(c.x, c.y);
      else draw(rectOf(c, c));
    },
    label: (x, y, first) => {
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
      if (first) parts.push(t("blocks.anchor"));
      return parts.join(", ");
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (
      (e.key === "Delete" || e.key === "Backspace") &&
      (e.target as Element | null)?.closest?.(".bf-grid")
    ) {
      e.preventDefault();
      drop();
      erase(focus.x, focus.y);
      return;
    }
    input.onKeyDown(e);
  };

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
        cellProps={review ? undefined : (x, y) => cellProps(x, y) as CellAttrs}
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
        {live && <LiveRect live={live} />}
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
