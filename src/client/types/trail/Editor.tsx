import type { RefObject } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  MAX_SIDE,
  MIN_SIDE,
  type Wall,
} from "../../../core/types/trail-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { moveFocus, useBoardKeys } from "../../board/keys";
import { PathLayer, type TailHandle } from "../../board/PathLayer";
import { mixStyle, tailPoint } from "../../board/pathStyle.ts";
import {
  boardPoint,
  type Cell,
  type Point,
  useBoardPointer,
} from "../../board/pointer";
import { BOARD_MAX, GRID_PAD } from "../../board/size";
import type { EditorProps } from "../../create/editor.ts";
import { Modes } from "../../create/Modes";
import { SizeControl } from "../../create/SizeControl";
import { addMessages, useT } from "../../i18n";
import { Button } from "../../ui/Button";
import { ClueDisc } from "./ClueDisc.tsx";
import {
  back,
  canStep,
  clear,
  type Doc,
  marksOf,
  press,
  randomize,
  resize,
  secondPath,
  step,
  stepAt,
  suggestMark,
  toggleMark,
  toggleWall,
} from "./edit.ts";
import "./strings.ts";
import "./view.css";
import "./editor.css";

export { blank, read, toData } from "./edit.ts";

addMessages({
  en: {
    "trail.mode": "What to edit",
    "trail.path": "Path",
    "trail.numbers": "Numbers",
    "trail.walls": "Walls",
    "trail.pathHow":
      "Drag through the cells to draw. Go back to shorten the path.",
    "trail.numbersHow":
      "Tap a cell on the path to add or remove its number. Both ends keep theirs.",
    "trail.wallsHow": "Tap the line between two cells to add or remove a wall.",
    "trail.wallsKeys": "Keys: Shift + arrow.",
    "trail.several": "There is another way. Add a number where the lines part.",
    "trail.wallUp": "wall above",
    "trail.wallDown": "wall below",
    "trail.wallLeft": "wall on the left",
    "trail.wallRight": "wall on the right",
    "trail.suggest": "Suggest a number",
    "trail.random": "Random path",
    "trail.clear": "Clear",
  },
  vi: {
    "trail.mode": "Phần cần chỉnh",
    "trail.path": "Đường đi",
    "trail.numbers": "Số",
    "trail.walls": "Tường",
    "trail.pathHow": "Kéo qua các ô để vẽ. Kéo ngược lại để rút ngắn đường đi.",
    "trail.numbersHow":
      "Chạm vào ô trên đường đi để thêm hoặc bỏ số. Hai đầu luôn có số.",
    "trail.wallsHow": "Chạm vào vạch giữa hai ô để thêm hoặc bỏ tường.",
    "trail.wallsKeys": "Phím: Shift + mũi tên.",
    "trail.several":
      "Còn một cách đi khác. Hãy thêm số ở chỗ hai đường tách ra.",
    "trail.wallUp": "tường phía trên",
    "trail.wallDown": "tường phía dưới",
    "trail.wallLeft": "tường bên trái",
    "trail.wallRight": "tường bên phải",
    "trail.suggest": "Gợi ý số",
    "trail.random": "Đường ngẫu nhiên",
    "trail.clear": "Xóa hết",
  },
});

const MODES = ["path", "numbers", "walls"] as const;
type Mode = (typeof MODES)[number];

/** How far from an edge a tap still counts for it, in px. */
const EDGE_REACH = 16;

/** The edge between two cells nearest to `p`, if it is within `reach`. */
function edgeNear({ w, h }: Doc, p: Point, reach: number): Wall | null {
  const x = Math.min(w - 1, Math.max(1, Math.round(p.x)));
  const y = Math.min(h - 1, Math.max(1, Math.round(p.y)));
  const offX = Math.abs(p.x - x);
  const offY = Math.abs(p.y - y);
  if (Math.min(offX, offY) > reach) return null;
  return offX < offY
    ? { x: x - 1, y: Math.floor(p.y), side: "r" }
    : { x: Math.floor(p.x), y: y - 1, side: "d" };
}

/** The other way: dashes on a light band, to be seen on the path too. */
const SecondLine = ({ points }: { points: string }) => (
  <>
    <polyline class="trail-edit__band" points={points} />
    <polyline class="trail-edit__second" points={points} />
  </>
);

export default function TrailEditor({
  doc,
  onChange,
  problems,
  second,
  disabled,
}: EditorProps<Doc>) {
  const t = useT();
  const { w, h, path, walls } = doc;
  const [mode, setMode] = useState<Mode>("path");
  const [shake, setShake] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState<Wall | null>(null);
  // The cell of the last suggested number, pulsed once (keyed by the count).
  const [hinted, setHinted] = useState<{ cell: Cell; n: number } | null>(null);
  const other = useMemo(() => secondPath(doc, second), [doc, second]);
  const suggested = useMemo(() => suggestMark(doc, second), [doc, second]);
  const numbers = marksOf(doc);
  const left = problems.flatMap(({ cells }) => cells ?? []);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  // The newest document: a fast drag edits several times before a render.
  const now = useRef(doc);
  now.current = doc;
  const edit = (next: Doc, join?: object) => {
    if (disabled || next === now.current) return;
    now.current = next;
    onChange(next, { join });
  };
  /** An edit that shakes the board when it is refused. */
  const attempt = (next: Doc) => {
    if (!disabled && next === now.current) setShake(true);
    else edit(next);
  };

  /** A key scrolls to the cell, a finger on the board never does. */
  const focusOn = (cell: Cell, preventScroll: boolean) =>
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${cell.x}"][data-y="${cell.y}"]`)
      ?.focus({ preventScroll });
  const headOf = (doc: Doc): Cell | null => {
    const head = doc.path.at(-1);
    return head ? { x: head[0], y: head[1] } : null;
  };
  const focusHead = (preventScroll = false) => {
    const head = headOf(now.current);
    if (head) focusOn(head, preventScroll);
  };

  /** The drag that is on, also its `join`; the finger and the live tail. */
  const stroke = useRef<object | null>(null);
  const finger = useRef<Point | null>(null);
  const tail = useRef<TailHandle | null>(null);
  const paintTail = () => {
    const { path } = now.current;
    const head = path.at(-1);
    if (!finger.current || !head) return;
    const can = ([x, y]: [number, number]) => canStep(now.current, { x, y });
    tail.current?.move(tailPoint(head, finger.current, can, path.at(-2)));
  };
  // From the new head, before paint.
  useLayoutEffect(paintTail, [path]);
  const endStroke = () => {
    if (!stroke.current) return;
    stroke.current = null;
    finger.current = null;
    tail.current?.release();
    setDragging(false);
    focusHead(true);
  };
  /** One change of the drag; whether the path grew. */
  const draw = (next: Doc) => {
    const grew = next.path.length > now.current.path.length;
    edit(next, stroke.current ?? undefined);
    // Complete: the drag ends, as in play, or the next cell would cut the path.
    if (grew && next.path.length === w * h) endStroke();
    return grew;
  };

  /** The edge a pointer is on. */
  const edgeAt = (point: Point) => {
    const { width } = rootRef.current.getBoundingClientRect();
    return edgeNear(doc, point, (EDGE_REACH * (w + 2 * GRID_PAD)) / width);
  };

  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !disabled,
    onDown: (cell, _kind, point) => {
      // The arrows go on from the tapped cell.
      focusOn(cell, true);
      if (mode === "numbers") {
        attempt(toggleMark(now.current, stepAt(now.current, cell)));
      } else if (mode === "walls") {
        const edge = edgeAt(point);
        if (edge) attempt(toggleWall(now.current, edge));
      } else {
        const next = press(now.current, cell);
        if (stepAt(next, cell) < 0) return setShake(true);
        stroke.current = {};
        setDragging(true);
        draw(next);
      }
    },
    onEnter: (cell, kind, point) => {
      if (!stroke.current) return;
      finger.current = point;
      if (draw(step(now.current, cell))) tick(kind);
    },
    onTrack: (point) => {
      if (!stroke.current) return;
      finger.current = point;
      paintTail();
    },
    onUp: endStroke,
  });

  const hasWall = (x: number, y: number, side: Wall["side"]) =>
    walls.some((wall) => wall.x === x && wall.y === y && wall.side === side);
  const numberAt = (x: number, y: number) =>
    numbers.indexOf(stepAt(doc, { x, y })) + 1;

  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const n = numberAt(x, y);
      return [
        t("trail.cell", { row: String(y + 1), col: String(x + 1) }),
        ...(n > 0 ? [t("trail.clue", { n: String(n) })] : []),
        ...(stepAt(doc, { x, y }) >= 0 ? [t("trail.onPath")] : []),
        ...(hasWall(x, y - 1, "d") ? [t("trail.wallUp")] : []),
        ...(hasWall(x, y, "d") ? [t("trail.wallDown")] : []),
        ...(hasWall(x - 1, y, "r") ? [t("trail.wallLeft")] : []),
        ...(hasWall(x, y, "r") ? [t("trail.wallRight")] : []),
      ].join(", ");
    },
    onActivate: (cell) => {
      if (mode === "numbers") {
        attempt(toggleMark(now.current, stepAt(now.current, cell)));
      } else if (mode === "path") {
        const next = press(now.current, cell);
        if (stepAt(next, cell) < 0) attempt(next);
        else edit(next);
      }
    },
    onUndo: () => {
      if (mode !== "path" || disabled) return;
      edit(back(now.current));
      focusHead();
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    const plain = !disabled && !e.altKey && !e.ctrlKey && !e.metaKey;
    const head = headOf(now.current);
    // Both stay on the cell at the board's border: no step and no wall there.
    const beside = plain && moveFocus(keys.focus, e.key, w, h);
    const next = plain && head && moveFocus(head, e.key, w, h);
    if (mode === "walls" && e.shiftKey && beside) {
      e.preventDefault();
      const { x, y } = keys.focus;
      if (e.repeat || (beside.x === x && beside.y === y)) return;
      attempt(
        toggleWall(now.current, {
          x: Math.min(x, beside.x),
          y: Math.min(y, beside.y),
          side: beside.y === y ? "r" : "d",
        }),
      );
    } else if (mode === "path" && next) {
      e.preventDefault();
      edit(step(now.current, next));
      focusHead();
    } else keys.onKeyDown(e);
  };

  const onHover = (e: PointerEvent) => {
    if (mode !== "walls" || disabled) return;
    if (e.pointerType !== "mouse" || e.buttons !== 0) return;
    const rect = rootRef.current.getBoundingClientRect();
    const point = boardPoint(rect, { x: e.clientX, y: e.clientY }, w, h);
    const edge = point && edgeAt(point);
    setHover((old) =>
      old?.x === edge?.x && old?.y === edge?.y && old?.side === edge?.side
        ? old
        : edge,
    );
  };
  // Only one that a tap would change.
  const edge =
    mode === "walls" && !disabled && hover && toggleWall(doc, hover) !== doc
      ? hover
      : null;

  // The board stands in a square that is the same for every size, so the tools
  // below keep their place too; a tall board is as high as the square.
  const share = Math.min(1, (w + 2 * GRID_PAD) / (h + 2 * GRID_PAD));

  return (
    <div
      class="trail-edit"
      data-mode={mode}
      data-disabled={disabled || undefined}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the board inside */}
      <div
        class="trail-edit__stage"
        style={{ maxWidth: `${BOARD_MAX}px` }}
        onKeyDown={onKeyDown}
        onPointerMove={onHover}
        onPointerLeave={() => setHover(null)}
      >
        <div
          class={shake ? "anim-shake" : undefined}
          style={{ width: `${share * 100}%` }}
          onAnimationEnd={(e) => {
            if (e.animationName === "shake") setShake(false);
          }}
        >
          <Grid
            w={w}
            h={h}
            walls={walls}
            label={t("trail.board")}
            rootRef={rootRef}
            cellProps={(x, y) =>
              ({
                ...keys.cellProps(x, y),
                "aria-disabled": disabled || undefined,
              }) as CellAttrs
            }
            renderCell={(x, y) => {
              const n = numberAt(x, y);
              return n === 0 ? null : (
                <g
                  class="trail__clue is-reached"
                  style={mixStyle(stepAt(doc, { x, y }), w * h - 1)}
                >
                  <ClueDisc n={n} />
                </g>
              );
            }}
          >
            {left.map(({ x, y }) => (
              <circle
                key={`${x},${y}`}
                class="trail-edit__left"
                cx={x + 0.5}
                cy={y + 0.5}
                r={0.07}
              />
            ))}
            {/* Every edit shows at once; the live tail has drawn a drag's */}
            <PathLayer
              cells={path}
              total={w * h}
              active={dragging}
              instant
              tailRef={tail}
            />
            {other && (
              <SecondLine
                points={other
                  .map(([x, y]) => `${x + 0.5},${y + 0.5}`)
                  .join(" ")}
              />
            )}
            {hinted && (
              <circle
                key={hinted.n}
                class="trail__hint"
                cx={hinted.cell.x + 0.5}
                cy={hinted.cell.y + 0.5}
                r={0.42}
              />
            )}
            {edge && (
              <line
                class="trail-edit__edge"
                x1={edge.side === "r" ? edge.x + 1 : edge.x}
                y1={edge.side === "r" ? edge.y : edge.y + 1}
                x2={edge.x + 1}
                y2={edge.y + 1}
              />
            )}
          </Grid>
        </div>
      </div>
      <Modes<Mode>
        label={t("trail.mode")}
        modes={MODES.map((id) => ({ id, name: t(`trail.${id}`) }))}
        value={mode}
        disabled={disabled}
        onChange={setMode}
      />
      <p class="note trail-edit__line">
        <span>
          {other ? (
            <>
              <svg viewBox="0 0 0.7 0.2" width={28} height={8} aria-hidden>
                <SecondLine points="0.05,0.1 0.65,0.1" />
              </svg>
              {t("trail.several")}
            </>
          ) : (
            t(`trail.${mode}How`)
          )}
          {!other && mode === "walls" && (
            <span class="trail-edit__keys"> {t("trail.wallsKeys")}</span>
          )}
        </span>
      </p>
      <div class="trail-edit__tools">
        {/* First, so it is right below what the line says */}
        <div class="trail-edit__row">
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled || suggested === null}
            onClick={() => {
              const at = suggested === null ? undefined : path[suggested];
              if (suggested === null || !at) return;
              edit(toggleMark(now.current, suggested));
              const cell = { x: at[0], y: at[1] };
              setHinted((old) => ({ cell, n: (old?.n ?? 0) + 1 }));
            }}
          >
            {t("trail.suggest")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => edit(randomize(now.current, Math.random))}
          >
            {t("trail.random")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => edit(clear(now.current))}
          >
            {t("trail.clear")}
          </Button>
        </div>
        <SizeControl
          w={w}
          h={h}
          min={MIN_SIDE}
          maxW={MAX_SIDE}
          maxH={MAX_SIDE}
          disabled={disabled}
          onChange={(w, h) => edit(resize(now.current, w, h))}
        />
      </div>
    </div>
  );
}
