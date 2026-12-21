import type { ComponentChildren } from "preact";
import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  BANDS,
  CROSS_NOTE,
  crossesOf,
  dataOf,
  FIRST_TAP,
  givenOf,
  RULE_TEXT,
  redsOf,
  STRIPS,
  type Strip,
  TAPS,
  TEXT,
  tilesOf,
} from "./guide-data";
import { FILL, FONT_MAX, guttersAt } from "./logic.ts";
import {
  ColClue,
  ColGutter,
  Cross,
  RowClue,
  RowGutter,
  Tile,
} from "./Shapes.tsx";
import "./guide.css";

// The "nonogram" guide: the three rules as a short list, each next to a tiny
// board drawn with the game's own Grid, tiles and numbers. One row at a time
// lights up and the hand taps as the game plays: a wrong try turns its line's
// numbers red (as the game does) until the hand taps it again into a cross,
// then the right cells fill. Then the check (TapDemo). A tile shows from its
// tap on (`data-after`), or for one tap only when it is tapped again
// (`data-during`); a cross shows from its tap on.

/** A strip's row-number gutter, in cell units (none when they are hidden). */
const leftOf = (s: Strip) =>
  s.showRows ? guttersAt(dataOf(s), FONT_MAX).left : 0;

/** Each board's slot, in cell units: the widest board with its row numbers. */
const SLOT = Math.max(...STRIPS.map((s) => leftOf(s) + s.w + 0.1));

/** A tap target over the cell: a soft tint while it is pressed. */
function Target({ id }: { id: string }) {
  return (
    <rect
      class="pxg-tap"
      data-tap={id}
      x={0.04}
      y={0.04}
      width={0.92}
      height={0.92}
    />
  );
}

function Board({ strip, k }: { strip: Strip; k: number }) {
  const first = FIRST_TAP[k] ?? 0;
  const d = dataOf(strip);
  const { top } = guttersAt(d, FONT_MAX);
  const left = leftOf(strip);
  const given = givenOf(strip);
  const tiles = tilesOf(strip);
  const crosses = crossesOf(strip);
  const reds = redsOf(strip);
  const redAt = (line: number) => reds.find((r) => r.k === line);
  const font = FONT_MAX;

  const renderCell = (x: number, y: number) => {
    const i = y * strip.w + x;
    const out: ComponentChildren[] = [];
    strip.taps.forEach(([tx, ty], j) => {
      if (tx === x && ty === y)
        out.push(<Target key={`t${j}`} id={`r${k}t${j}`} />);
    });
    if (given[i] === FILL) out.push(<Tile key="g" />);
    for (const t of tiles) {
      if (t.i !== i) continue;
      const when = String(first + t.from);
      out.push(
        t.until === undefined ? (
          <Tile key={`f${t.from}`} class="pxg-tile" data-after={when} />
        ) : (
          <Tile key={`f${t.from}`} class="pxg-tile" data-during={when} />
        ),
      );
    }
    for (const c of crosses) {
      if (c.i !== i) continue;
      out.push(
        <Cross
          key={`c${c.from}`}
          class="pxg-cross"
          data-after={String(first + c.from)}
        />,
      );
    }
    return out;
  };

  /** A line's numbers, and a red copy over them while the line is wrong. */
  const clue = (line: number, draw: (extra: object) => ComponentChildren) => {
    const red = redAt(line);
    return (
      <g key={line}>
        {draw({})}
        {red &&
          draw({
            class: "is-wrong pxg-red",
            "data-during": String(first + red.at),
          })}
      </g>
    );
  };

  const across = strip.w + 0.1;
  return (
    <div
      class="pxg-board"
      style={{
        width: `calc(var(--pxg-cell) * ${left + across})`,
        gridTemplateColumns: left > 0 ? `${left}fr ${across}fr` : "1fr",
      }}
    >
      {strip.showCols && (
        <>
          {left > 0 && <span />}
          <ColGutter w={strip.w} top={top}>
            {strip.cols.map((c, x) =>
              clue(strip.h + x, (extra) => (
                <ColClue clue={c} k={x} font={font} top={top} {...extra} />
              )),
            )}
          </ColGutter>
        </>
      )}
      {left > 0 && (
        <RowGutter h={strip.h} left={left}>
          {strip.rows.map((c, y) =>
            clue(y, (extra) => (
              <RowClue clue={c} k={y} font={font} left={left} {...extra} />
            )),
          )}
        </RowGutter>
      )}
      <Grid w={strip.w} h={strip.h} renderCell={renderCell} />
    </div>
  );
}

export default function NonogramGuide({ locale }: GuideProps) {
  return (
    <>
      {/* The demo's scene is hidden from assistive tech: the rules in words */}
      <ul class="pxg-sr">
        {STRIPS.map((s) => (
          <li key={s.rule}>{RULE_TEXT[locale][s.rule]}</li>
        ))}
      </ul>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={BANDS}>
        <ul class="pxg" data-check-at style={{ "--pxg-slot": String(SLOT) }}>
          {STRIPS.map((s, k) => (
            <li key={s.rule} class="pxg-rule">
              <span class="pxg-rule__lit" data-band={String(k)}>
                <span class="pxg-rule__on" />
                <span class="pxg-rule__done" />
              </span>
              <div class="pxg-slot">
                <Board strip={s} k={k} />
              </div>
              <span class="pxg-rule__text">{RULE_TEXT[locale][s.rule]}</span>
            </li>
          ))}
        </ul>
      </TapDemo>
      <p class="pxg-note">{CROSS_NOTE[locale]}</p>
    </>
  );
}
