import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  BANDS,
  FIRST_TAP,
  ROWS,
  RULE_TEXT,
  type RuleRow,
  TAPS,
  TEXT,
  tapsOf,
} from "./guide-data";
import { MarkGlyph, Shape } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "balance" guide: the four rules as a short list, each next to a tiny
// strip drawn with the game's own Grid and symbols. One row at a time lights
// up and the hand fills the strip's empty cell (a circle that breaks the rule
// shows red, and a second tap turns it into the square). Then the check
// (TapDemo).

/** A tap target over the cell: a soft tint while it is pressed. */
function Target({ id }: { id: string }) {
  return (
    <rect
      class="balg-tap"
      data-tap={id}
      x={0.04}
      y={0.04}
      width={0.92}
      height={0.92}
    />
  );
}

function Strip({ row, k }: { row: RuleRow; k: number }) {
  const w = row.cells.length;
  const first = FIRST_TAP[k] ?? 0;
  const renderCell = (x: number) => {
    const v = row.cells[x] ?? ".";
    if (v !== ".")
      return (
        <g class="balance__sym is-given">
          <Shape v={v} />
        </g>
      );
    if (tapsOf(row.v) === 1)
      return (
        <>
          <Target id={`r${k}`} />
          <g class="balance__sym is-user" data-after={String(first)}>
            <Shape v={row.v} />
          </g>
        </>
      );
    // The first tap's circle breaks the rule: red until the second tap.
    return (
      <>
        <Target id={`r${k}`} />
        <Target id={`r${k}b`} />
        <g class="balance__sym is-user" data-err="" data-during={String(first)}>
          <Shape v="0" />
        </g>
        <g class="balance__sym is-user" data-after={String(first + 1)}>
          <Shape v={row.v} />
        </g>
      </>
    );
  };
  return (
    <div class="balg-strip" style={`--w:${w}`}>
      <Grid w={w} h={1} renderCell={renderCell}>
        {row.mark && (
          // Larger than in the game: these cells are small and the mark is
          // the point of the row.
          <g
            class="balance__marks"
            transform={`translate(${row.mark.x + 1} 0.5) scale(1.6) translate(${-(row.mark.x + 1)} -0.5)`}
          >
            <MarkGlyph
              m={{ x: row.mark.x, y: 0, side: "r", kind: row.mark.kind }}
            />
          </g>
        )}
      </Grid>
    </div>
  );
}

export default function BalanceGuide({ locale }: GuideProps) {
  return (
    <>
      {/* The demo's scene is hidden from assistive tech: the rules in words */}
      <ul class="balg-sr">
        {ROWS.map((row) => (
          <li key={row.rule}>{RULE_TEXT[locale][row.rule]}</li>
        ))}
      </ul>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={BANDS}>
        <ul class="balg" data-check-at>
          {ROWS.map((row, k) => (
            <li key={row.rule} class="balg-rule">
              <span class="balg-rule__lit" data-band={String(k)}>
                <span class="balg-rule__on" />
                <span class="balg-rule__done" />
              </span>
              <Strip row={row} k={k} />
              <span class="balg-rule__text">{RULE_TEXT[locale][row.rule]}</span>
            </li>
          ))}
        </ul>
      </TapDemo>
    </>
  );
}
