import type { RefObject } from "preact";
import { useMemo, useRef } from "preact/hooks";
import {
  filledOf,
  lines,
  MAX_SIZE,
  MIN_SIZE,
  runs,
} from "../../../core/types/nonogram-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import { type Cell, useBoardPointer } from "../../board/pointer";
import { BOARD_MAX, GRID_PAD } from "../../board/size";
import type { EditorProps } from "../../create/editor.ts";
import { SizeControl } from "../../create/SizeControl";
import { addMessages, useT } from "../../i18n";
import { Button } from "../../ui/Button";
import {
  clear,
  type Doc,
  differing,
  invert,
  move,
  resize,
  setCell,
} from "./edit.ts";
import { layoutOf } from "./logic.ts";
import { ClueFrame, MajorLines, Tile } from "./Shapes.tsx";
import "./strings.ts";
import "./view.css";
import "./editor.css";

export { blank, read, toData } from "./edit.ts";

addMessages({
  en: {
    "nonogram.how":
      "Tap or drag to fill cells. Start on a filled cell to clear.",
    "nonogram.either":
      "These cells could also be the other way round. Change one of them.",
    "nonogram.eitherCell": "could also be the other way round",
    "nonogram.move": "Move",
    "nonogram.left": "Move left",
    "nonogram.up": "Move up",
    "nonogram.down": "Move down",
    "nonogram.right": "Move right",
    "nonogram.invert": "Invert",
    "nonogram.clear": "Clear",
  },
  vi: {
    "nonogram.how": "Chạm hoặc kéo để tô ô. Bắt đầu từ ô đã tô để xóa.",
    "nonogram.either":
      "Những ô này cũng có thể tô ngược lại. Hãy đổi một ô trong số đó.",
    "nonogram.eitherCell": "cũng có thể tô ngược lại",
    "nonogram.move": "Dời",
    "nonogram.left": "Dời sang trái",
    "nonogram.up": "Dời lên",
    "nonogram.down": "Dời xuống",
    "nonogram.right": "Dời sang phải",
    "nonogram.invert": "Đảo màu",
    "nonogram.clear": "Xóa hết",
  },
});

/** A line with more numbers than this gets smaller ones. */
const FULL_SIZE_RUNS = 6;

/**
 * The layout of a w × h board, whatever is drawn on it, so that it never moves
 * under the finger: room for the most numbers a line can have (every other
 * cell filled), up to FULL_SIZE_RUNS. More room would cost a 15 × 15 board on
 * a phone the size of its cells.
 */
function steadyLayout(w: number, h: number) {
  const most = (side: number) =>
    new Array<number>(Math.min(FULL_SIZE_RUNS, Math.ceil(side / 2))).fill(1);
  return layoutOf({ w, h, rows: [most(w)], cols: [most(h)] });
}

/** The sign of a cell that could be either: half filled, half empty. */
const EitherSign = () => (
  <>
    <circle class="pixel-edit__sign" cx={0.5} cy={0.5} r={0.19} />
    <path class="pixel-edit__half" d="M0.5 0.31a0.19 0.19 0 0 1 0 0.38z" />
  </>
);

const MOVES = [
  { name: "left", icon: "back", dx: -1, dy: 0 },
  { name: "up", icon: "back", dx: 0, dy: -1 },
  { name: "down", icon: "next", dx: 0, dy: 1 },
  { name: "right", icon: "next", dx: 1, dy: 0 },
] as const;

export default function NonogramEditor({
  doc,
  onChange,
  second,
  disabled,
}: EditorProps<Doc>) {
  const t = useT();
  const { w, h, rows } = doc;
  const filled = filledOf(rows);
  const clues = lines(w, h, filled).map(runs);
  const layout = useMemo(() => steadyLayout(w, h), [w, h]);
  const either = useMemo(
    () => new Set(differing(doc, second).map(({ x, y }) => y * w + x)),
    [doc, second],
  );
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  // The newest document: a fast drag edits several times before a render.
  const now = useRef(doc);
  now.current = doc;
  const edit = (next: Doc, join?: object) => {
    if (disabled || next === now.current) return;
    now.current = next;
    onChange(next, { join });
  };
  const isFilled = ({ x, y }: Cell) => filledOf(now.current.rows)[y * w + x];

  /** What the press made of its first cell; also the drag's `join`. */
  const stroke = useRef({ to: true });
  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !disabled,
    onDown: (cell) => {
      // The arrows go on from the tapped cell.
      rootRef.current
        ?.querySelector<SVGElement>(`[data-x="${cell.x}"][data-y="${cell.y}"]`)
        ?.focus({ preventScroll: true });
      stroke.current = { to: !isFilled(cell) };
      edit(setCell(now.current, cell, stroke.current.to), stroke.current);
    },
    onEnter: (cell, kind) => {
      const next = setCell(now.current, cell, stroke.current.to);
      if (next !== now.current) tick(kind);
      edit(next, stroke.current);
    },
  });

  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const i = y * w + x;
      return [
        t("nonogram.cell", { row: String(y + 1), col: String(x + 1) }),
        t(filled[i] ? "nonogram.filled" : "nonogram.empty"),
        ...(either.has(i) ? [t("nonogram.eitherCell")] : []),
      ].join(", ");
    },
    onActivate: (cell) => edit(setCell(now.current, cell, !isFilled(cell))),
  });

  // The board stands in a square that is the same for every size, so the tools
  // below keep their place too; a tall board is as high as the square.
  const across = layout.left + w + 2 * GRID_PAD;
  const down = layout.top + h + 2 * GRID_PAD;

  return (
    <div class="pixel pixel-edit" data-disabled={disabled || undefined}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the board inside */}
      <div
        class="pixel-edit__stage"
        style={{ maxWidth: `${BOARD_MAX}px` }}
        onKeyDown={keys.onKeyDown}
      >
        <div style={{ width: `${Math.min(1, across / down) * 100}%` }}>
          <ClueFrame
            data={{ w, h, rows: clues.slice(0, h), cols: clues.slice(h) }}
            layout={layout}
            line={(k) => {
              const { length } = clues[k] ?? [];
              return {
                // As a player finds it: "0" is done from the start.
                class: length === 0 ? "is-done" : undefined,
                font: layout.font * Math.min(1, FULL_SIZE_RUNS / length),
              };
            }}
          >
            <Grid
              w={w}
              h={h}
              label={t("nonogram.board")}
              rootRef={rootRef}
              cellProps={(x, y) =>
                ({
                  ...keys.cellProps(x, y),
                  "aria-disabled": disabled || undefined,
                }) as CellAttrs
              }
              renderCell={(x, y) => {
                const i = y * w + x;
                return (
                  <>
                    {filled[i] && <Tile />}
                    {either.has(i) && (
                      <>
                        <rect
                          class="pixel-edit__either"
                          x={0.07}
                          y={0.07}
                          width={0.86}
                          height={0.86}
                          rx={0.08}
                        />
                        <EitherSign />
                      </>
                    )}
                  </>
                );
              }}
            >
              <MajorLines w={w} h={h} />
            </Grid>
          </ClueFrame>
        </div>
      </div>
      <p class="note pixel-edit__line">
        <span>
          {either.size > 0 && (
            <svg viewBox="0.25 0.25 0.5 0.5" width={14} height={14} aria-hidden>
              <EitherSign />
            </svg>
          )}
          {t(either.size > 0 ? "nonogram.either" : "nonogram.how")}
        </span>
      </p>
      <div class="pixel-edit__tools">
        <SizeControl
          w={w}
          h={h}
          min={MIN_SIZE}
          maxW={MAX_SIZE}
          maxH={MAX_SIZE}
          disabled={disabled}
          onChange={(w, h) => edit(resize(now.current, w, h))}
        />
        <div class="pixel-edit__row">
          <div class="pixel-edit__moves">
            <span aria-hidden="true">{t("nonogram.move")}</span>
            {MOVES.map(({ name, icon, dx, dy }) => (
              <Button
                key={name}
                variant="icon"
                icon={icon}
                class={dy === 0 ? undefined : "pixel-edit__upright"}
                label={t(`nonogram.${name}`)}
                data-tip={t(`nonogram.${name}`)}
                disabled={disabled}
                onClick={() => edit(move(now.current, dx, dy))}
              />
            ))}
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => edit(invert(now.current))}
          >
            {t("nonogram.invert")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => edit(clear(now.current))}
          >
            {t("nonogram.clear")}
          </Button>
        </div>
      </div>
    </div>
  );
}
