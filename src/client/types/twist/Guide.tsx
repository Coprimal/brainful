import { Outline, PAD, viewOf } from "../../board/Outline";
import { Picture, Tiles } from "../../board/tiles";
import { cellsOf, stateAfter } from "../../board/turns.ts";
import { DemoTarget, DragDemo } from "../../help/DragDemo";
import type { GuideProps } from "../registry";
import {
  DEMO,
  KINDS,
  PAUSES,
  PULL,
  RULES,
  TAPS,
  TEXT,
  WAY,
} from "./guide-data";
import { blockOf, blocksOf, boardOf, type State } from "./logic.ts";
import { Block, Dot, Frame, toDot } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "twist" guide: a small board and its goal, drawn with the game's own
// tiles. The hand taps a dot, then drags round another one, until both look
// the same; then a strip per rule.

const B = boardOf(DEMO);
const [TAP, DRAG] = WAY;
const AFTER_TAP = stateAfter(B, [TAP]);

/** One cell of a strip's block, in px. */
const SMALL = 17;

/** A 2x2 block with its dot; `ways`: with the way of a drag round it. */
function Small({ s, ways }: { s: State; ways?: boolean }) {
  const w = ways ? 3.4 : 2 + 2 * PAD;
  const h = ways ? 3 : w;
  return (
    <svg
      class="tile-picture"
      viewBox={`${1 - w / 2} ${2 + PAD - h} ${w} ${h}`}
      style={{ width: `${w * SMALL}px` }}
      aria-hidden="true"
    >
      <Outline b={cellsOf(2)} />
      <Tiles n={2} s={s} even />
      <g transform="translate(1 1)">
        <g class="twistg-dot">
          <Dot />
        </g>
        {ways && (
          <path
            class="twistg-ways"
            d="M-1.34 -0.91A1.62 1.62 0 0 1 1.34 -0.91M-1.35 -1.33L-1.34 -0.91L-0.95 -1.06M0.95 -1.06L1.34 -0.91L1.35 -1.33"
          />
        )}
      </g>
    </svg>
  );
}

export default function TwistGuide({ locale }: GuideProps) {
  return (
    <>
      <DragDemo
        locale={locale}
        text={TEXT}
        taps={TAPS}
        kinds={KINDS}
        bands={PAUSES}
      >
        <div class="twistg-demo">
          <div class="twistg-goal">
            <span>{locale === "vi" ? "Đích" : "Goal"}</span>
            <Picture n={B.n} s={B.goal} even />
          </div>
          <div class="twistg-board" data-check-at>
            <svg
              class="tile-picture"
              viewBox={viewOf(cellsOf(B.n))}
              aria-hidden="true"
            >
              <Outline b={cellsOf(B.n)} />
              <Tiles n={B.n} s={B.start} even />
              {/* The tap lands: its block comes round */}
              <g class="twistg-layer" data-after={0}>
                <rect class="twistg-ground" width={B.n} height={B.n} />
                <Tiles n={B.n} s={AFTER_TAP} but={blockOf(B.n, TAP.on)} even />
                <g transform={toDot(TAP.on)}>
                  <g class="twistg-round">
                    <Block n={B.n} s={AFTER_TAP} block={TAP.on} />
                  </g>
                </g>
              </g>
              {/* The hand holds the other block, which follows it */}
              <g class="twistg-layer" data-after={1}>
                <rect class="twistg-ground" width={B.n} height={B.n} />
                <Tiles n={B.n} s={AFTER_TAP} but={blockOf(B.n, DRAG.on)} even />
                <g transform={toDot(DRAG.on)}>
                  <g data-pull={1} data-turn={90 * DRAG.by}>
                    <Block n={B.n} s={AFTER_TAP} block={DRAG.on} />
                  </g>
                </g>
              </g>
              {blocksOf(B.n).map((block) => (
                <g key={block} transform={toDot(block)}>
                  <Dot />
                </g>
              ))}
              {/* Where the hand goes: a dot, whose block shows its frame, and
                  the cells of the drag */}
              <g transform={toDot(TAP.on)}>
                <g data-tap={TAPS[0]}>
                  <Frame class="twistg-frame" />
                </g>
              </g>
              {PULL.map(([x, y], k) => (
                <DemoTarget
                  key={TAPS[k + 1]}
                  id={TAPS[k + 1] ?? ""}
                  x={x}
                  y={y}
                />
              ))}
            </svg>
          </div>
        </div>
      </DragDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, from, to }) => (
          <li key={text.en}>
            <span class="twistg-strip" aria-hidden="true">
              <Small s={from} ways={!to} />
              {to && (
                <svg class="twistg-then" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M1.500 5H8.500M5.700 2.200L8.500 5L5.700 7.800" />
                </svg>
              )}
              {to && <Small s={to} />}
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
