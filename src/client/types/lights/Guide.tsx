import type { ComponentChildren } from "preact";
import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  BANDS,
  FIRST_TAP,
  ROWS,
  type Row,
  RULE_TEXT,
  spansOf,
  TAPS,
  TEXT,
} from "./guide-data";
import {
  GoalPicture,
  LanternBase,
  LanternCaps,
  LanternLit,
} from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "lights" guide: the two rules as a short list, each next to a tiny
// board drawn with the game's own Grid and lanterns. One row at a time
// lights up and the hand taps as the game plays: on the first row the
// centre tap lights the plus, on the second two taps match the small goal
// beside the board. Then the check (TapDemo). A lantern's lit layer is on
// while one of its spans lasts: `data-during` for a span of one tap,
// `data-after` for one that lasts to the end.

/** Goal picture size, as a share of the board's cell. */
const GOAL_SHARE = 0.45;

/** A tap target over the cell: a soft tint while it is pressed. */
function Target({ id }: { id: string }) {
  return (
    <rect
      class="lgtg-tap"
      data-tap={id}
      x={0.04}
      y={0.04}
      width={0.92}
      height={0.92}
    />
  );
}

function Board({ row, k, cell }: { row: Row; k: number; cell: number }) {
  const first = FIRST_TAP[k] ?? 0;
  const spans = spansOf(row);
  const renderCell = (x: number, y: number) => {
    const i = y * row.w + x;
    const out: ComponentChildren[] = [];
    row.taps.forEach(([tx, ty], j) => {
      if (tx === x && ty === y)
        out.push(<Target key={`t${j}`} id={`r${k}t${j}`} />);
    });
    out.push(<LanternBase key="b" />);
    for (const s of spans) {
      if (s.i !== i) continue;
      const when = String(first + s.from);
      out.push(
        <LanternLit
          key={`l${s.from}`}
          {...(s.until === s.from + 1
            ? { "data-during": when }
            : { "data-after": when })}
        />,
      );
    }
    out.push(<LanternCaps key="c" />);
    return out;
  };
  return (
    <div class="lgtg-slot">
      <div class="lgtg-board" style={`--w:${row.w}`}>
        <Grid w={row.w} h={row.h} renderCell={renderCell} />
      </div>
      {row.showGoal && (
        <GoalPicture
          w={row.w}
          h={row.h}
          rows={row.goal}
          cell={Math.round(cell * GOAL_SHARE)}
        />
      )}
    </div>
  );
}

export default function LightsGuide({ locale }: GuideProps) {
  return (
    <>
      {/* The demo's scene is hidden from assistive tech: the rules in words */}
      <ul class="lgtg-sr">
        {ROWS.map((r) => (
          <li key={r.rule}>{RULE_TEXT[locale][r.rule]}</li>
        ))}
      </ul>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={BANDS}>
        <ul class="lgtg" data-check-at>
          {ROWS.map((r, k) => (
            <li key={r.rule} class="lgtg-rule">
              <span class="lgtg-rule__lit" data-band={String(k)}>
                <span class="lgtg-rule__on" />
                <span class="lgtg-rule__done" />
              </span>
              <Board row={r} k={k} cell={20} />
              <span class="lgtg-rule__text">{RULE_TEXT[locale][r.rule]}</span>
            </li>
          ))}
        </ul>
      </TapDemo>
    </>
  );
}
