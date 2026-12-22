import type { ComponentChildren } from "preact";
import { type LinkData, pairAt } from "../../../core/types/link-sim.ts";
import { Grid } from "../../board/Grid";
import { PathLayer } from "../../board/PathLayer";
import { TraceDemo } from "../../help/TraceDemo";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import {
  CELLS,
  DEMO,
  type Drawn,
  PAIR_OF,
  RULES,
  STARTS,
  TEXT,
} from "./guide-data";
import { cellsLeft } from "./logic.ts";
import { PairDot, PairInk } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "link" guide: the two rules, each with strips (what every cell being
// used means is shown on the same dots, wrong and right), and a small board
// whose lines the hand draws one after another.

function Board({ d, children }: { d: LinkData; children: ComponentChildren }) {
  return (
    <Grid
      w={d.w}
      h={d.h}
      renderCell={(x, y) => {
        const i = pairAt(d, [x, y]);
        return i < 0 ? null : <PairDot i={i} />;
      }}
    >
      {children}
    </Grid>
  );
}

function Strip({ strip: { d, lines }, mark }: { strip: Drawn; mark: boolean }) {
  const ok = cellsLeft(d, lines) === 0;
  return (
    <span class="linkg-strip" data-w={d.w} data-ok={ok ? "" : undefined}>
      <Board d={d}>
        {lines.map((line, i) => (
          <PairInk key={i} i={i}>
            <PathLayer cells={line} animate={false} />
          </PairInk>
        ))}
      </Board>
      {mark && <Icon name={ok ? "check" : "close"} size={14} />}
    </span>
  );
}

export default function LinkGuide({ locale }: GuideProps) {
  return (
    <>
      <TraceDemo
        locale={locale}
        text={TEXT}
        cells={CELLS}
        starts={STARTS}
        mark={(i) => ({ "data-pair": (PAIR_OF[i] ?? 0) + 1 })}
      >
        {(layer) => (
          <div class="linkg-board">
            <Board d={DEMO.d}>{layer}</Board>
          </div>
        )}
      </TraceDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, strips }) => (
          <li key={text.en}>
            <span class="linkg-strips" aria-hidden="true">
              {strips.map((strip, i) => (
                <Strip key={i} strip={strip} mark={strips.length > 1} />
              ))}
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
