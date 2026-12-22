import { Piece, TurnSign } from "../../board/Pieces.tsx";
import { lying, pieceOf, sizeOf } from "../../board/pieces.ts";
import { PiecesDemo } from "../../help/PiecesDemo";
import type { GuideProps } from "../registry";
import {
  BANDS,
  DEMO_SET,
  END,
  END_LINES,
  type Example,
  NO,
  RULES,
  STEPS,
  TAPS,
  TEXT,
  WAYS,
  YES,
} from "./guide-data";
import { Lines } from "./Lines.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "mirror" guide: what a mirror line is (a shape with one, a shape with
// none), a small made-up board and its tray (PiecesDemo) whose line shows at
// the end, then the other rules.

/** An example shape with its first mirror line, its middle at (x, y). */
function Shape({
  of: { rows, lines },
  k,
  x,
  y,
}: {
  of: Example;
  k: number;
  x: number;
  y: number;
}) {
  const [w, h] = sizeOf(rows);
  return (
    <g transform={`translate(${x} ${y})`}>
      <Piece rows={rows} k={k} />
      <g transform={`translate(${-w / 2} ${-h / 2})`}>
        <Lines lines={lines} />
      </g>
    </g>
  );
}

/** A check under the left picture, a cross under the right one. */
const Marks = () => (
  <>
    <path class="mirrorg-yes" d="M1.6 4.85l0.45 0.45 0.8 -0.9" />
    <path class="mirrorg-no" d="M6.2 4.5l0.8 0.8M7 4.5l-0.8 0.8" />
  </>
);

/** A square piece without its lines. */
const PLAIN: Example = { rows: ["##", "##"], lines: [] };

export default function MirrorGuide({ locale }: GuideProps) {
  return (
    <>
      <ul class="guide-rules">
        <li>
          <svg
            class="pieces-demo__strip"
            viewBox="0 0 8.6 5.6"
            aria-hidden="true"
          >
            <Shape of={YES} k={2} x={2} y={2} />
            <Shape of={NO} k={5} x={6.6} y={2} />
            <Marks />
          </svg>
          <span>{RULES.line[locale]}</span>
        </li>
      </ul>
      <PiecesDemo
        d={DEMO_SET}
        steps={STEPS}
        end={END}
        taps={TAPS}
        bands={BANDS}
        locale={locale}
        text={TEXT}
        checkAt="tray"
      >
        <g class="mirrorg-line" data-after={STEPS.length - 1}>
          <Lines lines={END_LINES} />
        </g>
      </PiecesDemo>
      <ul class="guide-rules">
        <li>
          <svg
            class="pieces-demo__strip"
            viewBox="0 0.35 6.4 2.5"
            aria-hidden="true"
          >
            <g transform="translate(1.55 1.6) scale(0.8)">
              <Piece rows={pieceOf(DEMO_SET, 1)} k={1} />
              <g transform="translate(1.5 -1) scale(1.5)">
                <TurnSign />
              </g>
            </g>
            <path
              class="pieces-demo__arrow"
              d="M3.4 1.6H4.2M3.95 1.35L4.2 1.6L3.95 1.85"
            />
            <g transform="translate(5.3 1.6) scale(0.8)">
              <Piece rows={lying(DEMO_SET, 1, 1)} k={1} />
            </g>
          </svg>
          <span>{RULES.turn[locale]}</span>
        </li>
        <li>
          <svg
            class="pieces-demo__strip"
            viewBox="0 0 8.6 5.6"
            aria-hidden="true"
          >
            <Shape of={PLAIN} k={0} x={1.1} y={2.2} />
            <Shape of={PLAIN} k={1} x={3.1} y={2.2} />
            <Shape of={PLAIN} k={0} x={5.6} y={1.1} />
            <Shape of={PLAIN} k={1} x={7.6} y={3.1} />
            <Marks />
          </svg>
          <span>{RULES.join[locale]}</span>
        </li>
        <li>
          <svg
            class="pieces-demo__strip"
            viewBox="0 0.45 10 3.1"
            aria-hidden="true"
          >
            <Shape of={WAYS[0]} k={3} x={1.5} y={2} />
            <Shape of={WAYS[1]} k={4} x={5} y={2} />
            <Shape of={WAYS[2]} k={6} x={8.4} y={2} />
          </svg>
          <span>{RULES.ways[locale]}</span>
        </li>
      </ul>
    </>
  );
}
