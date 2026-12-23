import { useId } from "preact/hooks";
import { Outline, PAD, viewOf } from "../../board/Outline";
import { Picture, Tile, Tiles } from "../../board/tiles";
import { cellsOf, stateAfter } from "../../board/turns.ts";
import { DemoTarget, DragDemo } from "../../help/DragDemo";
import type { GuideProps } from "../registry";
import {
  DEMO,
  HAND,
  KINDS,
  PAUSES,
  RULES,
  TAPS,
  TEXT,
  WAY,
} from "./guide-data";
import { boardOf, isRow, lineOf, type State } from "./logic.ts";
import { Arrow, Line } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "shift" guide: a small board and its goal, drawn with the game's own
// tiles. The hand drags a row, then a column, until both look the same; then
// a strip per rule.

const B = boardOf(DEMO);

/** The board before turn `k`, whose line goes along with the hand, or the end.
 * Each lies over the one before from the moment that turn is made. */
function Layer({ k }: { k: number }) {
  const s = stateAfter(B, WAY.slice(0, k));
  const turn = WAY[k];
  return (
    <g class="shiftg-layer" data-after={k > 0 ? 2 * k - 1 : undefined}>
      <rect class="shiftg-ground" width={B.n} height={B.n} />
      <Tiles n={B.n} s={s} but={turn && lineOf(B.n, turn.on)} />
      {turn && (
        <g
          data-pull={2 * k}
          data-dx={isRow(turn.on) ? turn.by : 0}
          data-dy={isRow(turn.on) ? 0 : turn.by}
        >
          <Line n={B.n} s={s} line={turn.on} />
        </g>
      )}
    </g>
  );
}

/** A row of tiles; `arrows`: with those at its ends, one of them pressed. */
function Row({ s, arrows }: { s: State; arrows?: boolean }) {
  const w = s.length;
  const more = arrows ? 0.6 : 0;
  const px = arrows ? 19 : 15;
  return (
    <svg
      class="tile-picture"
      viewBox={`${-PAD - more} ${-PAD} ${w + 2 * (PAD + more)} ${1 + 2 * PAD}`}
      style={{ width: `${(w + 2 * (PAD + more)) * px}px` }}
      aria-hidden="true"
    >
      <Outline b={{ w, h: 1, open: [...s].map(() => true) }} />
      {[...s].map((color, i) => (
        <g key={color} transform={`translate(${i} 0)`}>
          <Tile color={color} />
        </g>
      ))}
      {arrows &&
        [-1, 1].map((dx) => (
          <g
            key={dx}
            class="shiftg-end"
            transform={`translate(${dx < 0 ? -PAD - 0.32 : w + PAD + 0.32} 0.5) scale(1.5)`}
          >
            <Arrow dx={dx} dy={0} />
          </g>
        ))}
    </svg>
  );
}

export default function ShiftGuide({ locale }: GuideProps) {
  const clip = useId();
  return (
    <>
      <DragDemo
        locale={locale}
        text={TEXT}
        taps={TAPS}
        kinds={KINDS}
        bands={PAUSES}
      >
        <div class="shiftg-demo">
          <div class="shiftg-goal">
            <span>{locale === "vi" ? "Đích" : "Goal"}</span>
            <Picture n={B.n} s={B.goal} />
          </div>
          <div class="shiftg-board" data-check-at>
            <svg
              class="tile-picture"
              viewBox={viewOf(cellsOf(B.n))}
              aria-hidden="true"
            >
              <Outline b={cellsOf(B.n)} />
              <clipPath id={clip}>
                <rect width={B.n} height={B.n} />
              </clipPath>
              <g clip-path={`url(#${clip})`}>
                <Layer k={0} />
                <Layer k={1} />
                <Layer k={2} />
              </g>
              {/* Where the hand goes: the cells, which stay put */}
              {HAND.map(([x, y], k) => (
                <DemoTarget key={TAPS[k]} id={TAPS[k] ?? ""} x={x} y={y} />
              ))}
            </svg>
          </div>
        </div>
      </DragDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, from, to }) => (
          <li key={text.en}>
            <span class="shiftg-strip" aria-hidden="true">
              <Row s={from} arrows={!to} />
              {to && (
                <svg class="shiftg-then" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M1.500 5H8.500M5.700 2.200L8.500 5L5.700 7.800" />
                </svg>
              )}
              {to && <Row s={to} />}
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
