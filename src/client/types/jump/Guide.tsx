import type { ComponentChildren } from "preact";
import { parseBoard } from "../../../core/types/jump-sim.ts";
import { spot } from "../../board/moves.ts";
import { Outline, PAD, viewOf } from "../../board/Outline";
import { TapDemo } from "../../help/TapDemo";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import {
  DEMO,
  RESTS,
  RIGHT,
  RULES,
  type Strip,
  TAPS,
  TEXT,
  WRONG,
} from "./guide-data";
import { type Board, cellsOf, walkOf, waysFrom } from "./logic.ts";
import { Been, Cell, Piece, Way } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "jump" guide: a small board drawn with the game's own pieces. The hand
// leaps into a dead cell, takes it back and reaches the flag; then a strip per
// rule.

const B = parseBoard(DEMO) as Board;
const CELLS = cellsOf(B);
/** The tap the wrong leap lands with, and the one that takes it back. */
const WRONG_TAP = 0;
const BACK_TAP = 1;
/** Every cell of the play, with the tap that led there. */
const STAGES = [
  { tap: WRONG_TAP, at: walkOf(B, WRONG)[1] ?? 0, isDead: true },
  ...walkOf(B, RIGHT).map((at, k) => ({
    tap: BACK_TAP + k,
    at,
    isDead: false,
  })),
];
const move = (i: number) => `translate(${spot(B, i).x} ${spot(B, i).y})`;

/** The cells the piece can land on from `at`. */
const Ways = ({ at }: { at: number }) => (
  <>
    {waysFrom(B, at).map(({ to }) => (
      <g key={to} transform={move(to)}>
        <Way />
      </g>
    ))}
  </>
);

/** One leap of the piece from cell to cell, round what it carries. */
function Leap({
  from,
  to,
  children,
  ...on
}: {
  from: number;
  to: number;
  children: ComponentChildren;
  "data-after"?: number;
  "data-during"?: number;
}) {
  const [p, q] = [spot(B, from), spot(B, to)];
  return (
    <g
      class="jumpg-move"
      style={{ "--dx": `${q.x - p.x}px`, "--dy": `${q.y - p.y}px` }}
      {...on}
    >
      <g class="jumpg-lift">{children}</g>
    </g>
  );
}

/** The piece on its start, inside its leaps; its face is that of its cell. */
function Player() {
  let piece: ComponentChildren = (
    <>
      <Piece far={B.far[B.start] ?? 0} />
      {STAGES.map(({ tap, at, isDead }) => (
        <g key={tap} class="jumpg-face" data-during={tap}>
          <Piece far={B.far[at] ?? 0} />
          {isDead && (
            <g class="jumpg-dead" data-during={tap}>
              <Piece far={B.far[at] ?? 0} isDead />
            </g>
          )}
        </g>
      ))}
    </>
  );
  const right = walkOf(B, RIGHT);
  right.slice(1).forEach((to, k) => {
    piece = (
      <Leap from={right[k] ?? 0} to={to} data-after={BACK_TAP + 1 + k}>
        {piece}
      </Leap>
    );
  });
  return (
    <g transform={move(B.start)}>
      <Leap from={B.start} to={STAGES[0]?.at ?? 0} data-during={WRONG_TAP}>
        {piece}
      </Leap>
    </g>
  );
}

/** A row of cells, the piece's leap to the right drawn over them. */
function Row({ strip: { row, been = [] } }: { strip: Strip }) {
  const far = [...row].map((c) => (c === "*" ? 0 : c === "." ? -1 : Number(c)));
  const b = { w: far.length, h: 1, open: far.map((n) => n >= 0) };
  const to = far[0] ?? 0;
  const mid = 0.5 + to / 2;
  return (
    <svg
      class="jumpg-strip"
      viewBox={`${-PAD} -0.62 ${b.w + 2 * PAD} ${1.62 + PAD}`}
      aria-hidden="true"
    >
      <Outline
        b={b}
        draw={(i) => (
          <>
            <Cell far={far[i] ?? 0} been={been.includes(i)} />
            {i === to && <Way />}
            {i === 0 && <Piece far={to} />}
          </>
        )}
      />
      <path
        class="jumpg-arc"
        d={`M0.62 0C${mid - 0.5} -0.62 ${mid + 0.5} -0.62 ${to + 0.4} -0.02M${to + 0.42} -0.3L${to + 0.4} -0.02L${to + 0.12} -0.06`}
      />
    </svg>
  );
}

export default function JumpGuide({ locale }: GuideProps) {
  const right = walkOf(B, RIGHT);
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={RESTS}>
        <div class="jumpg-demo">
          <svg class="jumpg-board" viewBox={viewOf(B)} aria-hidden="true">
            <Outline
              b={CELLS}
              draw={(i) => (
                <>
                  {i === B.start && <Been />}
                  {right.includes(i) && i !== B.start && (
                    <g class="jumpg-tint" data-after={right.indexOf(i) + 1}>
                      <Been />
                    </g>
                  )}
                  {i === STAGES[0]?.at && (
                    <g class="jumpg-tint" data-during={WRONG_TAP}>
                      <Been />
                    </g>
                  )}
                  <Cell far={B.far[i] ?? 0} />
                </>
              )}
            />
            <g class="jumpg-until" data-after={WRONG_TAP}>
              <Ways at={B.start} />
            </g>
            {STAGES.map(({ tap, at }) => (
              <g key={tap} class="jumpg-ways" data-during={tap}>
                <Ways at={at} />
              </g>
            ))}
            <Player />
            {/* Where the hand goes: the cells, which stay put */}
            {B.far.map((_, i) => (
              <rect
                key={i}
                data-tap={`c${i}`}
                x={spot(B, i).x}
                y={spot(B, i).y}
                width={1}
                height={1}
                fill="none"
              />
            ))}
          </svg>
          <span class="jumpg-undo" data-tap="undo" data-check-at>
            <Icon name="undo" size={18} />
          </span>
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, strip }) => (
          <li key={text.en}>
            <Row strip={strip} />
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
