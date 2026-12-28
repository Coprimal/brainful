import type { ComponentChildren } from "preact";
import type { NonogramData } from "../../../core/types/nonogram-sim.ts";
import { CELL_FLOOR, fitWidth, GRID_PAD } from "../../board/size";
import { GAP, type Layout, LINE, NEAR, numbersOf } from "./logic.ts";
import "./shapes.css";

// The pixel board's drawings, shared by the view and the guide: a filled
// tile and a cross in cell units (a cell spans 0..1), and the clue gutters,
// two SVGs in the same cell units as the Grid beside them (its padding
// included), so they scale with it and stay lined up. An empty line's clue
// reads "0".

/** The baseline under a number's centre, as a share of the font size. */
const MID = 0.35;

/** A filled cell: a tile a little inside the cell, so the grid shows. */
export function Tile(props: {
  class?: string;
  style?: Record<string, string>;
  "data-after"?: string;
  "data-during"?: string;
}) {
  const { class: cls, ...rest } = props;
  return (
    <rect
      class={cls ? `pixel__tile ${cls}` : "pixel__tile"}
      x={0.07}
      y={0.07}
      width={0.86}
      height={0.86}
      rx={0.08}
      {...rest}
    />
  );
}

/** A crossed cell: the player's "this one is empty". */
export function Cross(props: { class?: string; "data-after"?: string }) {
  const { class: cls, ...rest } = props;
  return (
    <path
      class={cls ? `pixel__cross ${cls}` : "pixel__cross"}
      d="M0.33 0.33L0.67 0.67M0.67 0.33L0.33 0.67"
      {...rest}
    />
  );
}

type ClueProps = {
  clue: readonly number[];
  /** The line's index (row from the top, column from the left). */
  k: number;
  font: number;
  class?: string;
  "data-during"?: string;
};

/** One row's numbers, right-aligned against the grid. */
export function RowClue({
  clue,
  k,
  font,
  left,
  class: cls,
  ...rest
}: ClueProps & { left: number }) {
  return (
    <text
      class={cls ? `pixel__clue ${cls}` : "pixel__clue"}
      x={left - NEAR}
      y={k + 0.5 + MID * font}
      font-size={font}
      text-anchor="end"
      {...rest}
    >
      {numbersOf(clue).map((n, j) => (
        <tspan key={j} dx={j > 0 ? GAP * font : undefined}>
          {n}
        </tspan>
      ))}
    </text>
  );
}

/** One column's numbers, stacked down to the grid. */
export function ColClue({
  clue,
  k,
  font,
  top,
  class: cls,
  ...rest
}: ClueProps & { top: number }) {
  const ns = numbersOf(clue);
  const last = top - NEAR - font / 2;
  return (
    <text
      class={cls ? `pixel__clue ${cls}` : "pixel__clue"}
      font-size={font}
      text-anchor="middle"
      {...rest}
    >
      {ns.map((n, j) => (
        <tspan
          key={j}
          x={k + 0.5}
          y={last - (ns.length - 1 - j) * LINE * font + MID * font}
        >
          {n}
        </tspan>
      ))}
    </text>
  );
}

/** The row clues' gutter: `left` units wide, as tall as the Grid. */
export function RowGutter(props: {
  h: number;
  left: number;
  children: ComponentChildren;
}) {
  const { h, left } = props;
  const tall = h + 2 * GRID_PAD;
  return (
    <svg
      class="pixel__gutter pixel__gutter--rows"
      viewBox={`0 ${-GRID_PAD} ${left} ${tall}`}
      style={{ aspectRatio: `${left} / ${tall}` }}
      aria-hidden="true"
      focusable="false"
    >
      {props.children}
    </svg>
  );
}

/** The column clues' gutter: as wide as the Grid, `top` units tall. */
export function ColGutter(props: {
  w: number;
  top: number;
  children: ComponentChildren;
}) {
  const { w, top } = props;
  const wide = w + 2 * GRID_PAD;
  return (
    <svg
      class="pixel__gutter pixel__gutter--cols"
      viewBox={`${-GRID_PAD} 0 ${wide} ${top}`}
      style={{ aspectRatio: `${wide} / ${top}` }}
      aria-hidden="true"
      focusable="false"
    >
      {props.children}
    </svg>
  );
}

/**
 * A whole board: the Grid (`children`) with the numbers of `data` above it and
 * to its left. For the view and the editor, whose view.css lays it out.
 */
export function ClueFrame(props: {
  data: NonogramData;
  layout: Layout;
  /** How a line's numbers differ from the others: the rows, then the columns. */
  line: (k: number) => { class?: string; font?: number };
  children: ComponentChildren;
}) {
  const { w, h, rows, cols } = props.data;
  const { font, left, top, maxWidth } = props.layout;
  const across = w + 2 * GRID_PAD;
  const wide = left + across;
  return (
    <div
      class="pixel__board"
      // The whole follows the room, so the numbers stay on their lines
      data-fit=""
      style={{
        maxWidth: fitWidth(
          maxWidth,
          CELL_FLOOR * wide,
          wide / (top + h + 2 * GRID_PAD),
        ),
        gridTemplateColumns: `minmax(0, ${left}fr) minmax(0, ${across}fr)`,
      }}
    >
      <span class="pixel__corner" />
      <ColGutter w={w} top={top}>
        {cols.map((c, x) => (
          <ColClue
            key={x}
            clue={c}
            k={x}
            font={font}
            top={top}
            {...props.line(h + x)}
          />
        ))}
      </ColGutter>
      <RowGutter h={h} left={left}>
        {rows.map((c, y) => (
          <RowClue
            key={y}
            clue={c}
            k={y}
            font={font}
            left={left}
            {...props.line(y)}
          />
        ))}
      </RowGutter>
      {props.children}
    </div>
  );
}

/** Every 5th line a little heavier on a big board, to count by. */
export function MajorLines({ w, h }: { w: number; h: number }) {
  if (w < 10 && h < 10) return null;
  const major: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let x = 5; x < w; x += 5) major.push({ x1: x, y1: 0, x2: x, y2: h });
  for (let y = 5; y < h; y += 5) major.push({ x1: 0, y1: y, x2: w, y2: y });
  return (
    <>
      {major.map((l) => (
        <line key={`${l.x1},${l.y1},${l.x2}`} class="pixel__major" {...l} />
      ))}
    </>
  );
}
