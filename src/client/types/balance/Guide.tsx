import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  BANDS,
  BOARD,
  FILLS,
  FIRST_TAP,
  MARKS,
  RULE_LABEL,
  TAPS,
  TEXT,
  tapsOf,
} from "./guide-data";
import { MarkGlyph, Shape } from "./Shapes.tsx";
import "./guide.css";

// The "balance" guide: a small made-up board drawn with the game's own Grid
// and symbols, solved but for three cells. One at a time, a row, an "x" mark
// and an "=" mark light up; the hand taps the cell they force (twice for a
// square: circle, then square), and the rule flashes complete. Then the
// check (TapDemo).

const N = BOARD.length;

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

function renderCell(x: number, y: number) {
  const k = FILLS.findIndex((f) => f.x === x && f.y === y);
  const fill = FILLS[k];
  if (!fill) {
    const v = BOARD[y]?.[x] ?? ".";
    return (
      <g class="balance__sym is-given">
        <Shape v={v} />
      </g>
    );
  }
  const first = FIRST_TAP[k] ?? 0;
  const id = `c${x}${y}`;
  // A circle lands with its tap. A square shows the circle from the first
  // tap until the second lands, then the square (as the game cycles).
  if (tapsOf(fill.v) === 1)
    return (
      <>
        <Target id={id} />
        <g class="balance__sym is-user" data-after={String(first)}>
          <Shape v={fill.v} />
        </g>
      </>
    );
  return (
    <>
      <Target id={id} />
      <Target id={`${id}b`} />
      <g class="balance__sym is-user" data-during={String(first)}>
        <Shape v="0" />
      </g>
      <g class="balance__sym is-user" data-after={String(first + 1)}>
        <Shape v={fill.v} />
      </g>
    </>
  );
}

/** Each band: the rule's cells, tinted on the inset area like the game's
 * highlights (under the symbols, off the lines); a green layer for done. */
function Bands() {
  return (
    <>
      {FILLS.map((f, k) => {
        const rects = (cls: string) => (
          <g class={cls}>
            {f.cells.map(([cx, cy]) => (
              <rect
                key={`${cx},${cy}`}
                x={cx + 0.04}
                y={cy + 0.04}
                width={0.92}
                height={0.92}
              />
            ))}
          </g>
        );
        return (
          <g key={f.rule} class="balg-band" data-band={String(k)}>
            {rects("balg-band__on")}
            {rects("balg-band__done")}
          </g>
        );
      })}
    </>
  );
}

export default function BalanceGuide({ locale }: GuideProps) {
  return (
    <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={BANDS}>
      <div class="balg">
        <div class="balg-tags">
          {FILLS.map((f, k) => (
            <span key={f.rule} class="balg-tag" data-band={String(k)}>
              {RULE_LABEL[locale][f.rule]}
            </span>
          ))}
        </div>
        <div class="balg-board" data-check-at>
          <Grid w={N} h={N} renderCell={renderCell}>
            <Bands />
            <g class="balance__marks">
              {MARKS.map((m) => (
                <MarkGlyph key={`${m.x},${m.y},${m.side}`} m={m} />
              ))}
            </g>
          </Grid>
        </div>
      </div>
    </TapDemo>
  );
}
