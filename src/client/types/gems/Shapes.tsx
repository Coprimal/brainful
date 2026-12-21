import "./shapes.css";

// The gems board's drawings, in cell units (a cell spans 0..1), shared by the
// view and the guide: the gem (a brilliant-cut diamond, 62% of a cell across)
// and the dot (the player's "no gem" mark).

/** The outline: table, crown down to the girdle, pavilion down to the point. */
const OUTLINE = "M0.35 0.22H0.65L0.81 0.38L0.5 0.78L0.19 0.38Z";
/** The facets: the girdle, the crown's kites and the pavilion's two lines. */
const FACETS =
  "M0.19 0.38H0.81M0.35 0.22L0.42 0.38L0.5 0.22L0.58 0.38L0.65 0.22M0.42 0.38L0.5 0.78L0.58 0.38";
/** The lit facet: the crown's left side, catching the light. */
const SHINE = "M0.35 0.22L0.42 0.38H0.19Z";

/** The gem, centered in its cell. */
export function GemShape() {
  return (
    <g class="gems__shape">
      <path class="gems__body" d={OUTLINE} />
      <path class="gems__shine" d={SHINE} />
      <path class="gems__facets" d={FACETS} />
    </g>
  );
}

/** The dot: a small grey mark, "no gem here". */
export function DotShape() {
  return <circle class="gems__dot" cx={0.5} cy={0.5} r={0.075} />;
}
