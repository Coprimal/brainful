import type { ComponentChildren } from "preact";
import { stepText } from "./words.ts";
import "./row-line.css";

// One row of numbers and the box at its end, as the board and the guide draw
// it. Under the numbers there is room for the steps or for a text.

type Props = {
  shown: readonly number[];
  /** What the box holds. */
  text: string;
  /** Places before the box, the same for all rows: their boxes line up. */
  places: number;
  /** The steps under the numbers. */
  steps?: readonly number[] | undefined;
  /** Instead of the steps. */
  children?: ComponentChildren;
  /** With nothing under the numbers yet: a pale bar where the text will be. */
  bar?: boolean;
};

export function RowLine({ shown, text, places, steps, children, bar }: Props) {
  const from = places - shown.length + 1;
  return (
    <span class="seq-line" style={{ "--places": `${places}` }}>
      {shown.map((n, i) => (
        <span key={i} class="seq-line__n" style={{ gridColumn: from + i }}>
          {n}
        </span>
      ))}
      <span class={text ? "seq-line__box" : "seq-line__box is-empty"}>
        <span>{text || "?"}</span>
      </span>
      {steps?.map((n, i) => (
        <span
          key={i}
          class="seq-line__step"
          style={{ gridColumn: `${from + i} / span 2`, "--i": `${i}` }}
        >
          {stepText(n)}
        </span>
      ))}
      {children && <span class="seq-line__note">{children}</span>}
      {bar && !children && !steps && <span class="seq-line__bar" />}
    </span>
  );
}
