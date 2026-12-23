import { NONE, SIDES, shapesOf } from "../../../core/types/sight-sim.ts";
import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  cellTap,
  DEMO,
  FILLS,
  keyTap,
  LIT,
  RULES,
  TAPS,
  TEXT,
  WRONG,
  WRONG_TAP,
} from "./guide-data";
import { MARK } from "./logic.ts";
import { EdgeShape, Note, Shape } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "sight" guide: a small made-up board drawn with the game's own Grid and
// shapes, and a small copy of the pad. The hand puts a wrong
// shape down and sets it right, then fills one column after the other, each
// lit while it does. Under it, a strip per rule.

const { n } = DEMO;
const LINE = Array.from({ length: n }, (_, i) => i);
const PAD = 0.8;

function renderCell(x: number, y: number) {
  const k = FILLS.findIndex((f) => f.x === x && f.y === y);
  const fill = FILLS[k];
  if (!fill) {
    const c = DEMO.givens?.[y]?.[x] ?? NONE;
    return c === NONE ? null : <Shape s={c} />;
  }
  const isWrong = x === WRONG.x && y === WRONG.y;
  const sel = (tap: number) => (
    <rect
      class="sig-sel"
      data-tap={tap === cellTap(k) ? `c${x}${y}` : undefined}
      data-during={String(tap)}
      x={0.04}
      y={0.04}
      width={0.92}
      height={0.92}
    />
  );
  // Selected from its cell's tap until its shape lands, then the shape.
  return (
    <>
      {sel(cellTap(k))}
      {isWrong && (
        <>
          {sel(WRONG_TAP)}
          <g data-during={String(WRONG_TAP)}>
            <Shape s={WRONG.c} />
          </g>
        </>
      )}
      <g data-after={String(keyTap(k))}>
        <Shape s={fill.c} />
      </g>
    </>
  );
}

const EDGES = SIDES.flatMap((side) =>
  LINE.flatMap((at) => {
    const s = DEMO[side][at] ?? NONE;
    return s === NONE ? [] : [{ side, at, s }];
  }),
);

export default function SightGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={LIT}>
        <div class="sig">
          <div class="sig-board" data-check-at>
            <Grid
              w={n}
              h={n}
              pad={PAD}
              renderCell={renderCell}
              over={
                <>
                  {EDGES.map((e) => (
                    <EdgeShape key={`${e.side}${e.at}`} n={n} {...e} />
                  ))}
                  <g data-during={String(WRONG_TAP)}>
                    <EdgeShape
                      side="top"
                      at={WRONG.x}
                      n={n}
                      s={DEMO.top[WRONG.x] ?? ""}
                      state="broken"
                    />
                  </g>
                </>
              }
            >
              {LIT.map(({ x, from, wrong }, k) => (
                <g
                  key={from}
                  class={wrong ? "sig-band is-wrong" : "sig-band"}
                  data-band={String(k)}
                >
                  {["sig-band__on", "sig-band__done"].map((cls) => (
                    <g key={cls} class={cls}>
                      {LINE.map((y) => (
                        <rect
                          key={y}
                          x={x + 0.04}
                          y={y + 0.04}
                          width={0.92}
                          height={0.92}
                        />
                      ))}
                    </g>
                  ))}
                </g>
              ))}
            </Grid>
          </div>
          <div class="bf-pad sig-pad">
            {shapesOf(DEMO).map((s) => (
              <span key={s} class="bf-pad__key" data-tap={`k${s}`}>
                <svg viewBox="0 0 1 1" aria-hidden="true">
                  <Shape s={s} />
                </svg>
              </span>
            ))}
          </div>
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ id, row, edge, over, text }) => (
          <li key={id}>
            <span class="sig-strip" aria-hidden="true">
              <svg viewBox="-0.8 -0.04 4.86 1.08" aria-hidden="true">
                <rect class="bf-bg" width={4} height={1} rx={0.16} />
                <path class="sig-lines" d="M1 0V1M2 0V1M3 0V1" />
                <rect class="bf-outline" width={4} height={1} rx={0.16} />
                {over && (
                  <path class="sig-sight" d={`M0.12 0.5H${over + 0.12}`} />
                )}
                {[...row].map((c, x) =>
                  c === NONE ? null : (
                    <g key={x} transform={`translate(${x} 0)`}>
                      {c === MARK ? <Note /> : <Shape s={c} />}
                    </g>
                  ),
                )}
                {edge && <EdgeShape side={edge.side} at={0} n={4} s={edge.s} />}
              </svg>
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
