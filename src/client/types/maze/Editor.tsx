import type { RefObject } from "preact";
import { useMemo, useRef, useState } from "preact/hooks";
import {
  DOORS,
  doorOf,
  KEYS,
  keyOf,
  MAX_COLS,
  MAX_ROWS,
} from "../../../core/types/maze-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import {
  DoorTile,
  ExitFlag,
  KeyToken,
  StartRing,
} from "../../board/MazePieces";
import { type Cell, useBoardPointer } from "../../board/pointer";
import { BOARD_MAX, GRID_PAD } from "../../board/size";
import { WallBlocks } from "../../board/WallBlocks";
import type { EditorProps } from "../../create/editor.ts";
import { Modes } from "../../create/Modes";
import { SizeControl } from "../../create/SizeControl";
import { addMessages, useT } from "../../i18n";
import { Button } from "../../ui/Button";
import {
  clear,
  type Doc,
  MIN_SIDE,
  paint,
  place,
  resize,
  type Thing,
  type Tool,
  wayOut,
} from "./edit.ts";
import "../../board/maze.css";
import "./editor.css";

export { blank, read, toData } from "./edit.ts";

addMessages({
  en: {
    "maze.map": "Map of the maze",
    "maze.cell": "Row {row}, column {col}",
    "maze.look": "needs a look",
    "maze.tool": "Tool",
    "maze.wall": "Wall",
    "maze.path": "Path",
    "maze.start": "Start",
    "maze.exit": "Exit",
    "maze.key": "Key",
    "maze.door": "Door",
    "maze.color": "Color and shape",
    "maze.shape0": "circle",
    "maze.shape1": "square",
    "maze.shape2": "triangle",
    "maze.shape3": "diamond",
    "maze.keyOf": "{shape} key",
    "maze.doorOf": "{shape} door",
    "maze.wallHow": "Tap or drag to build walls. The start and the exit stay.",
    "maze.pathHow": "Tap or drag to open a path. The start and the exit stay.",
    "maze.startHow": "Tap a cell to put the start there, or drag it.",
    "maze.exitHow": "Tap a cell to put the exit there, or drag it.",
    "maze.keyHow":
      "Tap to place the key, drag to move it. Tap it again to remove it.",
    "maze.doorHow":
      "Tap to place a door, drag to move it. Tap it again to remove it.",
    "maze.digits": "Keyboard: 1 to 6. 5 or 6 again: next color.",
    "maze.wayOut": "Show the way out",
    "maze.clear": "Clear",
  },
  vi: {
    "maze.map": "Bản đồ mê cung",
    "maze.cell": "Hàng {row}, cột {col}",
    "maze.look": "cần xem lại",
    "maze.tool": "Công cụ",
    "maze.wall": "Tường",
    "maze.path": "Lối đi",
    "maze.start": "Bắt đầu",
    "maze.exit": "Lối ra",
    "maze.key": "Chìa",
    "maze.door": "Cửa",
    "maze.color": "Màu và hình",
    "maze.shape0": "hình tròn",
    "maze.shape1": "hình vuông",
    "maze.shape2": "hình tam giác",
    "maze.shape3": "hình thoi",
    "maze.keyOf": "chìa {shape}",
    "maze.doorOf": "cửa {shape}",
    "maze.wallHow":
      "Chạm hoặc kéo để xây tường. Điểm xuất phát và lối ra giữ nguyên.",
    "maze.pathHow":
      "Chạm hoặc kéo để mở lối đi. Điểm xuất phát và lối ra giữ nguyên.",
    "maze.startHow": "Chạm vào một ô để đặt điểm xuất phát, hoặc kéo nó đi.",
    "maze.exitHow": "Chạm vào một ô để đặt lối ra, hoặc kéo nó đi.",
    "maze.keyHow": "Chạm để đặt chìa, kéo để dời. Chạm lại vào chìa để bỏ.",
    "maze.doorHow": "Chạm để đặt cửa, kéo để dời. Chạm lại vào cửa để bỏ.",
    "maze.digits": "Phím: 1 đến 6. Bấm lại 5 hoặc 6 để đổi màu.",
    "maze.wayOut": "Hiện đường ra",
    "maze.clear": "Xóa hết",
  },
});

const TOOLS: Tool[] = ["wall", "path", "start", "exit", "key", "door"];
const COLORS = [...KEYS].map((_, k) => k);

type Letter = "#" | "." | Thing;

/** What a tool puts on the map; `k`: the colour of a key or a door. */
function letterOf(tool: Tool, k: number): Letter {
  if (tool === "key") return KEYS[k] as Thing;
  if (tool === "door") return DOORS[k] as Thing;
  return ({ wall: "#", path: ".", start: "S", exit: "E" } as const)[tool];
}

const letterAt = ({ rows }: Doc, { x, y }: Cell) => rows[y]?.[x];

/** What stands on a cell, as in play; nothing for a wall or a path. */
function Piece({ letter }: { letter: string }) {
  if (letter === "S") return <StartRing />;
  if (letter === "E") return <ExitFlag />;
  if (keyOf(letter) >= 0) return <KeyToken k={keyOf(letter)} />;
  if (doorOf(letter) >= 0) return <DoorTile k={doorOf(letter)} open={false} />;
  return null;
}

/** A tool's or a colour's picture. */
const Picture = ({ letter }: { letter: Letter }) => (
  <svg viewBox="0 0 1 1" width={24} height={24} aria-hidden="true">
    {(letter === "#" || letter === ".") && (
      <rect
        class={letter === "#" ? "bf-blocks" : "maze-edit__path"}
        x={0.12}
        y={0.12}
        width={0.76}
        height={0.76}
        rx={0.14}
      />
    )}
    <Piece letter={letter} />
  </svg>
);

/** A line around a cell on a light band, to be seen on whatever is there. */
const Ring = ({
  at,
  inset,
  class: cls,
}: {
  at: Cell;
  inset: number;
  class: string;
}) => (
  <g class={cls} transform={`translate(${at.x} ${at.y})`}>
    {["band", "line"].map((part) => (
      <rect
        key={part}
        class={`maze-edit__${part}`}
        x={inset}
        y={inset}
        width={1 - 2 * inset}
        height={1 - 2 * inset}
        rx={0.14}
      />
    ))}
  </g>
);

/** A drag, also its `join`: the letter it puts down, whatever tool is next. */
type Stroke = {
  what: Letter;
  /** The map a thing is put on: as it was at the press, without the thing. */
  base: Doc;
  /** The press was on the very same thing: a tap takes it away. */
  same: boolean;
};

export default function MazeEditor({
  doc,
  onChange,
  problems,
  disabled,
}: EditorProps<Doc>) {
  const t = useT();
  const h = doc.rows.length;
  const w = doc.rows[0]?.length ?? 0;
  const letters = [...doc.rows.join("")];
  const cellOf = (i: number): Cell => ({ x: i % w, y: Math.floor(i / w) });
  const [tool, setTool] = useState<Tool>("wall");
  const [color, setColor] = useState(0);
  const [shake, setShake] = useState(false);
  // Stays on while there is no way out.
  const [showWay, setShowWay] = useState(false);
  const way = useMemo(() => wayOut(doc), [doc]);
  const marked = problems.flatMap(({ cells }) => cells ?? []);
  const what = letterOf(tool, color);
  const hasColor = tool === "key" || tool === "door";
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  // The newest document: a fast drag edits several times before a render.
  const now = useRef(doc);
  now.current = doc;
  const edit = (next: Doc, join?: object) => {
    if (disabled || next === now.current) return;
    now.current = next;
    onChange(next, { join });
  };
  /** The map with `what` on the cell; null when that is refused. */
  const put = (doc: Doc, cell: Cell, what: Letter) =>
    what === "#" || what === "."
      ? paint(doc, cell, what === "#")
      : place(doc, cell, what);

  const stroke = useRef<Stroke | null>(null);
  /** Whether the drag may be on this cell. */
  const drag = ({ what, base }: Stroke, cell: Cell, kind?: string) => {
    const from = what === "#" || what === "." ? now.current : base;
    // Never `put` on the same thing: that would take it away.
    const next = letterAt(from, cell) === what ? from : put(from, cell, what);
    if (kind && next && next !== now.current) tick(kind);
    if (next) edit(next, stroke.current ?? undefined);
    return next !== null;
  };

  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !disabled,
    onDown: (cell) => {
      // The arrows go on from the tapped cell.
      rootRef.current
        ?.querySelector<SVGElement>(`[data-x="${cell.x}"][data-y="${cell.y}"]`)
        ?.focus({ preventScroll: true });
      const same = letterAt(now.current, cell) === what;
      const base = (same && put(now.current, cell, what)) || now.current;
      stroke.current = { what, base, same };
      if (same || drag(stroke.current, cell)) return;
      stroke.current = null;
      setShake(true);
    },
    onEnter: (cell, kind) => {
      if (stroke.current) drag(stroke.current, cell, kind);
    },
    onUp: (tap) => {
      const { current } = stroke;
      if (tap && current?.same) edit(current.base);
      stroke.current = null;
    },
  });

  const nameOf = (letter: string) => {
    const k = Math.max(keyOf(letter), doorOf(letter));
    if (k >= 0) {
      const shape = t(`maze.shape${k}`);
      return t(keyOf(letter) >= 0 ? "maze.keyOf" : "maze.doorOf", { shape });
    }
    const tool = TOOLS.find((tool) => letterOf(tool, 0) === letter);
    return t(`maze.${tool}`).toLowerCase();
  };

  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) =>
      [
        t("maze.cell", { row: String(y + 1), col: String(x + 1) }),
        nameOf(letters[y * w + x] ?? "#"),
        ...(marked.some((cell) => cell.x === x && cell.y === y)
          ? [t("maze.look")]
          : []),
      ].join(", "),
    onActivate: (cell) => {
      if (disabled) return;
      const next = put(now.current, cell, what);
      if (next) edit(next);
      else setShake(true);
    },
  });

  /** 1 to 6 pick a tool, from the board and from the tools. */
  const onDigit = (e: KeyboardEvent & { currentTarget: HTMLElement }) => {
    if (disabled || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const picked = /^[1-6]$/.test(e.key) ? TOOLS[Number(e.key) - 1] : undefined;
    const from = e.target instanceof Element ? e.target : null;
    if (!picked || !from?.closest(".bf-grid, .modes")) return;
    e.preventDefault();
    if (picked !== tool) setTool(picked);
    else if (hasColor) setColor((color + 1) % COLORS.length);
    // The focus goes along: the colours may be about to go.
    if (from.closest(".modes")) {
      e.currentTarget
        .querySelector<HTMLInputElement>(
          `.modes__item:nth-of-type(${e.key}) input`,
        )
        ?.focus();
    }
  };

  // A tall board is as high as the stage is wide.
  const share = Math.min(1, (w + 2 * GRID_PAD) / (h + 2 * GRID_PAD));

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the board and the tools inside
    <div
      class="maze-edit"
      data-disabled={disabled || undefined}
      onKeyDown={onDigit}
    >
      {/* Above the board, whose height it changes: a next press hits it too */}
      <SizeControl
        w={w}
        h={h}
        min={MIN_SIDE}
        maxW={MAX_COLS}
        maxH={MAX_ROWS}
        disabled={disabled}
        onChange={(w, h) => edit(resize(now.current, w, h))}
      />
      {/* biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the board inside */}
      <div
        class="maze-edit__stage"
        dir="ltr"
        style={{ maxWidth: `${BOARD_MAX}px` }}
        onKeyDown={keys.onKeyDown}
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
            label={t("maze.map")}
            rootRef={rootRef}
            cellProps={(x, y) =>
              ({
                ...keys.cellProps(x, y),
                "aria-disabled": disabled || undefined,
              }) as CellAttrs
            }
            // The walls hide the cells' own focus ring. Outside a mark's.
            over={<Ring at={keys.focus} inset={0} class="maze-edit__focus" />}
          >
            <WallBlocks
              board={{ w, h, walls: letters.map((c) => c === "#") }}
            />
            <g class="maze-edit__things">
              {letters.map((letter, i) => {
                const { x, y } = cellOf(i);
                return letter === "#" || letter === "." ? null : (
                  <g key={`${x},${y}`} transform={`translate(${x} ${y})`}>
                    <Piece letter={letter} />
                  </g>
                );
              })}
              {showWay && way && (
                <polyline
                  class="maze__walk"
                  points={way
                    .map(({ x, y }) => `${x + 0.5},${y + 0.5}`)
                    .join(" ")}
                />
              )}
              {marked.map((cell) => (
                <Ring
                  key={`${cell.x},${cell.y}`}
                  at={cell}
                  inset={0.1}
                  class="maze-edit__mark"
                />
              ))}
            </g>
          </Grid>
        </div>
      </div>
      <div class="maze-edit__tools" style={{ maxWidth: `${BOARD_MAX}px` }}>
        <Modes<Tool>
          label={t("maze.tool")}
          modes={TOOLS.map((id) => ({
            id,
            name: (
              <>
                <Picture letter={letterOf(id, color)} />
                {t(`maze.${id}`)}
              </>
            ),
          }))}
          value={tool}
          disabled={disabled}
          onChange={setTool}
        />
      </div>
      {hasColor && (
        <Modes
          label={t("maze.color")}
          modes={COLORS.map((k) => ({
            id: String(k),
            name: (
              <>
                <Picture
                  letter={letterOf(tool === "door" ? "door" : "key", k)}
                />
                <span class="sr-only">{t(`maze.shape${k}`)}</span>
              </>
            ),
          }))}
          value={String(color)}
          disabled={disabled}
          onChange={(k) => setColor(Number(k))}
        />
      )}
      <p class="note maze-edit__text">
        <span>
          {t(`maze.${tool}How`)}
          <span class="maze-edit__keys"> {t("maze.digits")}</span>
        </span>
      </p>
      <div class="maze-edit__row">
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={showWay}
          disabled={disabled || way === null}
          onClick={() => setShowWay(!showWay)}
        >
          {t("maze.wayOut")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => edit(clear(now.current))}
        >
          {t("maze.clear")}
        </Button>
      </div>
    </div>
  );
}
