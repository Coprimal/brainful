import type { ComponentChildren } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import { countsOf, widthOf } from "../../../core/types/mines-sim.ts";
import { Grid } from "../../board/Grid";
import { fitStage } from "../../help/fitStage";
import { prefersStill } from "../../help/script";
import { StepsContext } from "../../help/steps";
import { Glove } from "../../help/TraceDemo";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import { DEMO, FRAMES, RULES, TEXT } from "./guide-data";
import { FLAG, OPEN } from "./logic.ts";
import { At, Flag, Hit, Lid, Num, Patch } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The mines guide: a small board that plays itself with the game's own rules
// and drawings, one mine included, then a strip per rule.

const W = widthOf(DEMO);
const COUNTS = countsOf(DEMO);
const LAST = FRAMES.length - 1;

/** The frame to show; loops, and starts over on Replay. */
function useFrame() {
  const [calm] = useState(prefersStill);
  const { replay } = useContext(StepsContext);
  const [i, setI] = useState(calm ? LAST : 0);
  useEffect(() => {
    if (!calm) setI(0);
  }, [replay, calm]);
  useEffect(() => {
    if (calm) return;
    const next = i === LAST ? 0 : i + 1;
    const timer = setTimeout(() => setI(next), FRAMES[i]?.ms ?? 0);
    return () => clearTimeout(timer);
  }, [i, replay, calm]);
  return FRAMES[i] ?? FRAMES[0];
}

function Demo() {
  const f = useFrame();
  if (!f) return null;
  const hand = `translate(calc(var(--c) * ${(f.at % W) + 0.5}), calc(var(--c) * ${Math.floor(f.at / W) + 0.6}))`;
  return (
    <div class="demo-stage" ref={fitStage} aria-hidden="true" inert>
      <div class={f.hit >= 0 ? "mng-board anim-shake" : "mng-board"}>
        <Grid
          w={W}
          h={DEMO.rows.length}
          renderCell={(x, y) => {
            const i = y * W + x;
            const m = f.marks[i];
            if (i === f.hit) return <Hit />;
            if (m === OPEN) return <Num n={COUNTS[i] ?? 0} />;
            return (
              <>
                <Lid class={f.down && i === f.at ? "is-pressed" : ""} />
                {(m === FLAG || f.solved) && <Flag />}
              </>
            );
          }}
        />
        <span class="mng-hand" style={{ transform: hand }}>
          <span class={f.down ? "is-down" : ""}>
            <Glove />
          </span>
        </span>
        <span class={f.solved ? "demo-check is-on" : "demo-check"}>
          <span class="demo-check__badge">
            <Icon name="check" size={22} />
          </span>
        </span>
      </div>
    </div>
  );
}

const Strip = ({ children }: { children: ComponentChildren }) => (
  <span class="mng-strip" aria-hidden="true">
    {children}
  </span>
);

export default function MinesGuide({ locale }: GuideProps) {
  return (
    <>
      <div class="demo">
        <Demo />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules">
        <li>
          <Strip>
            <Patch w={3} h={3}>
              {Array.from({ length: 9 }, (_, i) => (
                <At key={i} x={i % 3} y={Math.floor(i / 3)}>
                  {i === 4 ? <Num n={2} /> : <Lid />}
                  {(i === 0 || i === 5) && <Flag />}
                </At>
              ))}
            </Patch>
          </Strip>
          <span>{RULES.number[locale]}</span>
        </li>
        <li>
          <Strip>
            <Patch w={3} h={2}>
              {[0, 1, 2, 5].map((i) => (
                <At key={i} x={i % 3} y={Math.floor(i / 3)}>
                  <Lid />
                  {i === 0 ? <Flag /> : <Tick />}
                </At>
              ))}
              {[0, 1].map((x) => (
                <At key={x} x={x} y={1}>
                  <Num n={1} />
                </At>
              ))}
            </Patch>
          </Strip>
          <span>{RULES.safe[locale]}</span>
        </li>
        <li>
          <Strip>
            <Patch w={3} h={2}>
              {[0, 0, 1, 1, 1, 1].map((n, i) => (
                <At key={i} x={i % 3} y={Math.floor(i / 3)}>
                  <Num n={n} />
                </At>
              ))}
            </Patch>
          </Strip>
          <span>{RULES.blank[locale]}</span>
        </li>
        <li>
          <Strip>
            <Patch w={2} h={1}>
              <Lid />
              <At x={1} y={0}>
                <Lid />
                <Flag />
              </At>
            </Patch>
          </Strip>
          <span>{RULES.flag[locale]}</span>
        </li>
        <li>
          <Strip>
            <Patch w={2} h={1}>
              <Hit />
              <At x={1} y={0}>
                <Lid />
              </At>
            </Patch>
          </Strip>
          <span>{RULES.mine[locale]}</span>
        </li>
      </ul>
    </>
  );
}

/** On a cell that is safe to open. */
const Tick = () => (
  <path class="mng-tick" d="M0.310 0.520L0.450 0.660L0.700 0.360" />
);
