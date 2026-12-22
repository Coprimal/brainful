import { Grid } from "../../board/Grid";
import { DemoLive, DemoTarget, DragDemo } from "../../help/DragDemo";
import type { GuideProps } from "../registry";
import {
  BANDS,
  FIRST_TARGET,
  givenBlocks,
  KINDS,
  piecesOf,
  RULE_TEXT,
  STRIPS,
  type Strip,
  TAPS,
  TEXT,
  targetsOf,
} from "./guide-data";
import { BlockShape, ClueDisc } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "blocks" guide: the three rules as a short list, each next to a tiny
// board drawn with the game's own Grid, numbers and tints. One row at a time
// lights up and the hand plays it as the game does: it presses a cell, drags
// (an outline grows after it) and lets go to put a block down, or taps. A
// block that breaks the row's rule shows red until the hand replaces or
// removes it. Then the check.

function Board({ strip, k }: { strip: Strip; k: number }) {
  const first = FIRST_TARGET[k] ?? 0;
  const targets = targetsOf(strip, k);
  const renderCell = (x: number, y: number) => {
    const clue = strip.clues.find((c) => c.x === x && c.y === y);
    return clue ? <ClueDisc n={clue.n} /> : null;
  };
  return (
    <div class="blkg-board" style={`--w:${strip.w}`}>
      <Grid w={strip.w} h={strip.h} renderCell={renderCell}>
        {givenBlocks(strip).map((b) => (
          <BlockShape key={`g${b.x},${b.y}`} {...b} />
        ))}
        {piecesOf(strip).map((p) => (
          <g
            key={`p${p.after}`}
            class="blkg-piece"
            data-after={String(first + p.after)}
            data-until={
              p.until === undefined ? undefined : String(first + p.until)
            }
          >
            <BlockShape {...p} />
          </g>
        ))}
        {strip.moves.map((m, j) => {
          const t = targets.find((tg) => tg.id === `r${k}m${j}a`);
          if (!t) return null;
          return (
            <DemoLive
              key={`l${t.id}`}
              at={first + targets.indexOf(t)}
              a={[m[0], m[1]]}
              b={[m[2], m[3]]}
            />
          );
        })}
        {targets.map((t) => (
          <DemoTarget key={t.id} id={t.id} x={t.x} y={t.y} />
        ))}
      </Grid>
    </div>
  );
}

export default function BlocksGuide({ locale }: GuideProps) {
  return (
    <>
      {/* The demo's scene is hidden from assistive tech: the rules in words */}
      <ul class="blkg-sr">
        {STRIPS.map((s) => (
          <li key={s.rule}>{RULE_TEXT[locale][s.rule]}</li>
        ))}
      </ul>
      <DragDemo
        locale={locale}
        text={TEXT}
        taps={TAPS}
        kinds={KINDS}
        bands={BANDS}
      >
        <ul class="blkg" data-check-at>
          {STRIPS.map((s, k) => (
            <li key={s.rule} class="blkg-rule">
              <span class="blkg-rule__lit" data-band={String(k)}>
                <span class="blkg-rule__on" />
                <span class="blkg-rule__done" />
              </span>
              <Board strip={s} k={k} />
              <span class="blkg-rule__text">{RULE_TEXT[locale][s.rule]}</span>
            </li>
          ))}
        </ul>
      </DragDemo>
    </>
  );
}
