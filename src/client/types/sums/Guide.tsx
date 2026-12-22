import { Grid } from "../../board/Grid";
import { DemoLive, DemoTarget, DragDemo } from "../../help/DragDemo";
import type { GuideProps } from "../registry";
import {
  DEMO,
  FOUND,
  KINDS,
  MOVES,
  RULES,
  type Strip,
  TAPS,
  TARGET,
  TARGETS,
  TEXT,
} from "./guide-data";
import { stepsIn } from "./logic.ts";
import { Digit, Goal, Outline, SumBadge } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "sums" guide: what to find, a small board the hand plays to the end
// (DragDemo), then the other rules, each with a strip of the same target.

const digits = (rows: readonly string[]) => (x: number, y: number) => (
  <Digit n={rows[y]?.[x] ?? ""} />
);

function StripBoard({ strip: { rows, rects, wrong } }: { strip: Strip }) {
  const steps = stepsIn(rects);
  const [first] = rects;
  const sum = [...(rows[0] ?? "")]
    .slice(first?.x, (first?.x ?? 0) + (first?.w ?? 0))
    .reduce((s, n) => s + Number(n), 0);
  return (
    <div class="sumsg-strip" aria-hidden="true">
      <Grid
        w={rows[0]?.length ?? 0}
        h={rows.length}
        renderCell={digits(rows)}
        over={
          wrong &&
          first && (
            <SumBadge x={first.x} y={first.y} n={sum} wrong scale={1.4} />
          )
        }
      >
        {rects.map((r, i) => (
          <Outline key={r.x} r={r} i={wrong ? undefined : i} step={steps[i]} />
        ))}
      </Grid>
    </div>
  );
}

function Rules({ of, locale }: { of: typeof RULES } & GuideProps) {
  return (
    <ul class="guide-rules">
      {of.map(({ text, strip }) => (
        <li key={text.en}>
          <StripBoard strip={strip} />
          <span>{text[locale]}</span>
        </li>
      ))}
    </ul>
  );
}

const STEPS_IN = stepsIn(FOUND.map((f) => f.r));

export default function SumsGuide({ locale }: GuideProps) {
  return (
    <>
      <Rules of={RULES.slice(0, 1)} locale={locale} />
      <DragDemo locale={locale} text={TEXT} taps={TAPS} kinds={KINDS}>
        <div class="sumsg">
          <Goal
            label={TARGET[locale]}
            target={DEMO.target}
            total={FOUND.length}
            dot={(i) => ({ "data-after": String(FOUND[i]?.after) })}
          />
          <div class="sumsg-board" data-check-at>
            <Grid w={3} h={2} renderCell={digits(DEMO.rows)}>
              {FOUND.map(({ r, after }, i) => (
                <g key={after} data-after={String(after)}>
                  <Outline r={r} i={i} step={STEPS_IN[i]} />
                </g>
              ))}
              {MOVES.map(([x0, y0, x1, y1], m) => {
                const at = TAPS.indexOf(`m${m}a`);
                return (
                  at >= 0 && (
                    <DemoLive key={at} at={at} a={[x0, y0]} b={[x1, y1]} />
                  )
                );
              })}
              {TARGETS.map((t) => (
                <DemoTarget key={t.id} id={t.id} x={t.x} y={t.y} />
              ))}
            </Grid>
          </div>
        </div>
      </DragDemo>
      <Rules of={RULES.slice(1)} locale={locale} />
    </>
  );
}
