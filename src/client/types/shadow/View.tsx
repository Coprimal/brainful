import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  type Board,
  count,
  fits,
  type Heights,
  parseBoard,
  rowsOf,
  startOf,
} from "../../../core/types/shadow-sim.ts";
import { fewest } from "../../../core/types/shadow-solve.ts";
import { IsoBoard } from "../../board/IsoBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  addTo,
  fromPlan,
  isSolved,
  nextHint,
  onPlan,
  reviewHeights,
  stepFrom,
  takeFrom,
  withHeight,
} from "./logic.ts";
import {
  cellOf,
  itemsOf,
  Outlines,
  Plan,
  roomOf,
  topItem,
  topOf,
  Walls,
} from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "shadow.board":
      "Shadows board. Arrow keys choose a tower, Enter adds a cube, a digit sets the height, Backspace takes one cube away.",
    "shadow.count": "Cubes: {now} / {goal}",
    "shadow.over.one": "Both shadows fit. Now do it with 1 cube fewer.",
    "shadow.over.other": "Both shadows fit. Now do it with {n} cubes fewer.",
    "shadow.at": "Row {row}, column {col}: {h}.",
    "shadow.empty": "stays empty",
    "shadow.wants": "Its row wants {side}, its column {front}.",
  },
  vi: {
    "shadow.board":
      "Bàn Xếp bóng. Phím mũi tên để chọn tháp, Enter thêm một khối, phím số đặt độ cao, Backspace bớt một khối.",
    "shadow.count": "Số khối: {now} / {goal}",
    "shadow.over.one": "Cả hai bóng đã khớp. Giờ hãy bớt đi 1 khối.",
    "shadow.over.other": "Cả hai bóng đã khớp. Giờ hãy bớt đi {n} khối.",
    "shadow.at": "Hàng {row}, cột {col}: {h}.",
    "shadow.empty": "để trống",
    "shadow.wants": "Hàng này cần {side}, cột này cần {front}.",
  },
});

/** The floor plan's width at most, and that of one of its cells (px). */
const PLAN = 170;
const PLAN_CELL = 42;

export default function ShadowView(props: ViewProps) {
  const board = useMemo(() => parseBoard(props.level.data), [props.level.data]);
  return board ? <ShadowBoard {...props} board={board} /> : null;
}

function ShadowBoard(props: ViewProps & { board: Board }) {
  const { board, mode, submission, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const { n } = board;
  const t = useT();
  const review = mode === "review";
  const goal = useMemo(() => fewest(board), [board]);
  const reviewed = () => reviewHeights(board, submission) ?? startOf(board);
  const [heights, setHeights] = useState<Heights>(() =>
    review ? reviewed() : startOf(board),
  );
  const now = useRef(heights);
  const history = useRef<Heights[]>([]);
  // The tower the keys are on, or a hint has just built; `isShown`: marked.
  const [cursor, setCursor] = useState({ cell: 0, isShown: false });
  const [quarter, setQuarter] = useState(0);
  const [shake, setShake] = useState(false);

  const show = (next: Heights) => {
    now.current = next;
    setHeights(next);
  };
  const isDone = () => isSolved(board, now.current);

  /** Shows a building that differs from the last one, as one step to undo. */
  const build = (next: Heights, cell: number, isShown: boolean) => {
    if (review || isDone()) return;
    setCursor({ cell, isShown });
    if (next.every((h, i) => h === now.current[i])) return;
    history.current.push(now.current);
    show(next);
    if (isDone() && !onSubmit({ heights: rowsOf(board, next) }).ok)
      setShake(true);
  };
  const tap = (cell: number) => {
    if (cell >= 0) build(addTo(board, now.current, cell), cell, false);
  };
  const takeBack = (cell: number) => {
    if (cell >= 0) build(takeFrom(now.current, cell), cell, false);
  };

  useEffect(() => {
    if (review) show(reviewed());
  }, [review, board, submission]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    history.current = [];
    show(startOf(board));
    setCursor({ cell: 0, isShown: false });
    setShake(false);
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    const before = review || isDone() ? undefined : history.current.pop();
    if (before) show(before);
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    const hint = nextHint(board, now.current);
    if (hint)
      build(withHeight(now.current, hint.cell, hint.h), hint.cell, true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [heights, review, onCanUndo]);

  const onKey = (e: KeyboardEvent) => {
    const { cell } = cursor;
    const digit = /^[1-9]$/.test(e.key) ? Number(e.key) : 0;
    if (e.key === "Enter" || e.key === " ") {
      build(addTo(board, now.current, cell), cell, true);
    } else if (digit > 0 && digit <= board.top) {
      if (board.marked[cell])
        build(withHeight(now.current, cell, digit), cell, true);
    } else if (e.key === "Backspace" || e.key === "Delete") {
      build(takeFrom(now.current, cell), cell, true);
    } else return;
    e.preventDefault();
  };

  const cubes = count(heights);
  const extra = cubes - goal;
  const isOver = !review && extra > 0 && fits(board, heights);
  const isMarked = cursor.isShown && !review;
  const at = onPlan(n, quarter, cursor.cell);
  const [col, row] = [cursor.cell % n, Math.floor(cursor.cell / n)];
  const over = t(extra === 1 ? "shadow.over.one" : "shadow.over.other", {
    n: String(extra),
  });

  return (
    <div
      class={shake ? "shadow anim-shake" : "shadow"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <p class="shadow__count" data-over={extra > 0 ? "" : undefined}>
        {t("shadow.count", { now: String(cubes), goal: String(goal) })}
      </p>
      <IsoBoard
        w={roomOf(n)}
        h={roomOf(n)}
        top={topOf(board)}
        items={itemsOf(n, heights)}
        name={t("shadow.board")}
        resetKey={resetKey}
        say={[
          t("shadow.at", {
            row: String(row + 1),
            col: String(col + 1),
            h: String(heights[cursor.cell] || t("shadow.empty")),
          }),
          t("shadow.wants", {
            side: String(board.side[row]),
            front: String(board.front[col]),
          }),
          t("shadow.count", { now: String(cubes), goal: String(goal) }),
        ].join(" ")}
        review={review}
        mark={isMarked ? topItem(heights, cursor.cell) : undefined}
        back={(view) => <Walls board={board} heights={heights} view={view} />}
        over={(view) => (
          <Outlines board={board} heights={heights} view={view} />
        )}
        hasCursor
        onTap={(id) => tap(cellOf(id))}
        onBack={(id) => takeBack(cellOf(id))}
        onStep={(dir) =>
          setCursor((c) => ({
            cell: c.isShown ? stepFrom(n, c.cell, dir) : c.cell,
            isShown: true,
          }))
        }
        onKey={onKey}
        onTurn={(by) => setQuarter((q) => q + by)}
      >
        <Plan
          w={n}
          h={n}
          cellMax={Math.min(PLAN_CELL, PLAN / n)}
          cubes={(x, y) => heights[fromPlan(n, quarter, { x, y })] ?? 0}
          isMarked={(x, y) => isMarked && at.x === x && at.y === y}
          onTap={(x, y) => tap(fromPlan(n, quarter, { x, y }))}
          onBack={(x, y) => takeBack(fromPlan(n, quarter, { x, y }))}
        />
      </IsoBoard>
      <p class="shadow__over" role="status">
        {isOver && <span>{over}</span>}
      </p>
    </div>
  );
}
