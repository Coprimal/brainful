import type { Color, Shape } from "../../../core/types/cards-sim.ts";
import type { Card } from "./logic.ts";
import "./shapes.css";

// What the board and the guide draw: a card's shape in its color, and the
// card's face. Each color has a pattern of its own (red plain, yellow dotted,
// blue striped), so color is not the only sign.

const BODY: Record<Shape, string> = {
  o: "M12 2.6A9.4 9.4 0 0 1 12 21.4A9.4 9.4 0 0 1 12 2.6Z",
  t: "M12 4L21 19.8H3Z",
  s: "M4.2 4.2H19.8V19.8H4.2Z",
};
/** Points, drawn as round dots. */
const DOTS: Record<Shape, string> = {
  o: "M8.4 9.2h0M15.6 9.2h0M12 15.8h0",
  t: "M12 9.6h0M8.2 16h0M15.8 16h0",
  s: "M8 8h0M16 8h0M12 12h0M8 16h0M16 16h0",
};
const STRIPES: Record<Shape, string> = {
  o: "M6.4 9.2H17.6M6.4 14.8H17.6",
  t: "M10.4 11.6H13.6M7.2 16.6H16.8",
  s: "M6.8 9.2H17.2M6.8 14.8H17.2",
};

export function Mark({ c, s }: { c: Color; s: Shape }) {
  return (
    <svg
      class="cards-mark"
      data-color={c}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path class="cards-mark__body" d={BODY[s]} />
      {c === "y" && <path class="cards-mark__dots" d={DOTS[s]} />}
      {c === "b" && <path class="cards-mark__stripes" d={STRIPES[s]} />}
    </svg>
  );
}

/** A card's number and shape, side by side. */
export const Face = ({ n, card }: { n: number; card: Card }) => (
  <>
    <span class="cards-n">{n}</span>
    <Mark {...card} />
  </>
);

/** The cross over a card that is out. */
export const Cross = () => (
  <svg class="cards-cross" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 5L19 19M19 5L5 19" />
  </svg>
);
