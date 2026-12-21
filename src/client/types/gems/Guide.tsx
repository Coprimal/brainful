import type { ComponentChildren } from "preact";
import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  BANDS,
  FIRST_TAP,
  RULE_TEXT,
  STRIPS,
  type Strip,
  stepsOf,
  TAPS,
  TEXT,
} from "./guide-data";
import { GEM } from "./logic.ts";
import { DotShape, GemShape } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "gems" guide: the four rules as a short list, each next to a tiny board
// drawn with the game's own Grid, colors and marks. One row at a time lights
// up and the hand taps as the game cycles (a dot, then a gem); on the touch
// row the first gem goes diagonally next to another, both show red, and a
// third tap clears it before the gem goes elsewhere. Then the check
// (TapDemo).

/** A tap target over the cell: a soft tint while it is pressed. */
function Target({ id }: { id: string }) {
  return (
    <rect
      class="gemg-tap"
      data-tap={id}
      x={0.04}
      y={0.04}
      width={0.92}
      height={0.92}
    />
  );
}

/** A gem or a dot, red when it breaks a rule. */
function Mark({ v, err, ...on }: { v: string; err?: boolean } & OnAttrs) {
  return (
    <g class="gems__mark" data-err={err ? "" : undefined} {...on}>
      {v === GEM ? <GemShape /> : <DotShape />}
    </g>
  );
}

type OnAttrs = { "data-after"?: string; "data-during"?: string };

function Board({ strip, k }: { strip: Strip; k: number }) {
  const first = FIRST_TAP[k] ?? 0;
  const steps = stepsOf(strip);
  const regions = strip.regions?.map((row) =>
    [...row].map((ch) => ch.charCodeAt(0) - 64),
  );
  const renderCell = (x: number, y: number) => {
    const at = `${x},${y}`;
    const out: ComponentChildren[] = [];
    // A clash shows only until the next tap (each board ends clash-free).
    steps.forEach((s, j) => {
      if (s.bad.includes(at))
        out.push(
          <rect
            key={`e${j}`}
            class="gemg-err"
            data-during={String(first + j)}
            x={0.04}
            y={0.04}
            width={0.92}
            height={0.92}
          />,
        );
    });
    steps.forEach((s, j) => {
      if (s.x === x && s.y === y)
        out.push(<Target key={`t${j}`} id={`r${k}t${j}`} />);
    });
    if (strip.givens.some(([gx, gy]) => gx === x && gy === y)) {
      out.push(<Mark key="g" v={GEM} />);
      steps.forEach((s, j) => {
        if (s.bad.includes(at))
          out.push(
            <Mark key={`ge${j}`} v={GEM} err data-during={String(first + j)} />,
          );
      });
    }
    steps.forEach((s, j) => {
      if (s.x !== x || s.y !== y || s.v === ".") return;
      const when = String(first + j);
      out.push(
        <Mark
          key={`m${j}`}
          v={s.v}
          err={s.bad.includes(at)}
          {...(s.stays ? { "data-after": when } : { "data-during": when })}
        />,
      );
    });
    return out;
  };
  return (
    <div class="gemg-board" style={`--w:${strip.w}`}>
      <Grid
        w={strip.w}
        h={strip.h}
        regions={regions}
        regionTints
        renderCell={renderCell}
      />
    </div>
  );
}

export default function GemsGuide({ locale }: GuideProps) {
  return (
    <>
      {/* The demo's scene is hidden from assistive tech: the rules in words */}
      <ul class="gemg-sr">
        {STRIPS.map((s) => (
          <li key={s.rule}>{RULE_TEXT[locale][s.rule]}</li>
        ))}
      </ul>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={BANDS}>
        <ul class="gemg" data-check-at>
          {STRIPS.map((s, k) => (
            <li key={s.rule} class="gemg-rule">
              <span class="gemg-rule__lit" data-band={String(k)}>
                <span class="gemg-rule__on" />
                <span class="gemg-rule__done" />
              </span>
              <Board strip={s} k={k} />
              <span class="gemg-rule__text">{RULE_TEXT[locale][s.rule]}</span>
            </li>
          ))}
        </ul>
      </TapDemo>
    </>
  );
}
