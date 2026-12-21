import "./shapes.css";

// The lanterns board's drawings, shared by the view and the guide. A lantern
// in cell units (a cell spans 0..1): a dark paper body, the lit layer over it
// (a soft glow and the warm body, shown with `.is-on`), then the caps on top.
// GoalPicture draws a level's picture small, one dot per lantern.

/** The body: a rounded paper lantern, 46% of a cell across. */
const BODY = { x: 0.27, y: 0.27, width: 0.46, height: 0.48, rx: 0.19 };
/** The ribs: the middle line and two bows. */
const RIBS =
  "M0.5 0.28V0.74M0.4 0.29Q0.33 0.51 0.4 0.73M0.6 0.29Q0.67 0.51 0.6 0.73";

/** The dark lantern under everything. */
export function LanternBase() {
  return (
    <g class="lights__base">
      <rect class="lights__body" {...BODY} />
      <path class="lights__ribs" d={RIBS} />
    </g>
  );
}

/** The lit layer: glow and warm body. `on` shows it; other attributes (the
 * guide's data-after / data-during) pass through. */
export function LanternLit({
  on,
  ...rest
}: {
  on?: boolean;
  "data-after"?: string;
  "data-during"?: string;
}) {
  return (
    <g class={on ? "lights__lit is-on" : "lights__lit"} {...rest}>
      <circle class="lights__glow" cx={0.5} cy={0.51} r={0.42} />
      <rect class="lights__body is-lit" {...BODY} />
      <path class="lights__ribs is-lit" d={RIBS} />
    </g>
  );
}

/** The caps, top and bottom, over both layers. */
export function LanternCaps() {
  return (
    <g class="lights__caps">
      <rect x={0.41} y={0.2} width={0.18} height={0.08} rx={0.03} />
      <rect x={0.41} y={0.74} width={0.18} height={0.07} rx={0.03} />
    </g>
  );
}

/** A whole lantern, lit or dark. */
export function Lantern({ on }: { on: boolean }) {
  return (
    <>
      <LanternBase />
      <LanternLit on={on} />
      <LanternCaps />
    </>
  );
}

/** The picture to match, small: `cell` px per lantern. Decorative (the
 * view's cell labels say each lantern's goal). */
export function GoalPicture({
  w,
  h,
  rows,
  cell,
}: {
  w: number;
  h: number;
  rows: readonly string[];
  cell: number;
}) {
  const pad = 0.12;
  return (
    <svg
      class="lights-goal"
      viewBox={`${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}`}
      width={Math.round((w + 2 * pad) * cell)}
      height={Math.round((h + 2 * pad) * cell)}
      aria-hidden="true"
      focusable="false"
    >
      <rect class="lights-goal__bg" x={0} y={0} width={w} height={h} rx={0.3} />
      {rows.flatMap((row, y) =>
        [...row].map((ch, x) => (
          <circle
            key={`${x},${y}`}
            class={ch === "*" ? "lights-goal__dot is-lit" : "lights-goal__dot"}
            cx={x + 0.5}
            cy={y + 0.5}
            r={ch === "*" ? 0.34 : 0.22}
          />
        )),
      )}
    </svg>
  );
}
