import type { ComponentChildren } from "preact";
import { spot } from "../../board/moves.ts";
import { Outline, Ring, viewOf } from "../../board/Outline";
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
import { boardOf, type Jump, type PegsData, waysFrom } from "./logic.ts";
import { Hole, Peg } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "pegs" guide: a row of holes drawn with the game's own pieces. The hand
// jumps the wrong way, takes it back and leaves one peg; then a strip per rule.

const B = boardOf(DEMO);
/** The tap a jump lands with: the wrong one is taken back at the next tap. */
const WRONG_TAP = 0;
const tapOf = (k: number) => k + 2;

const slide = ({ from, to }: Jump) => ({
  "--dx": `${spot(B, to).x - spot(B, from).x}px`,
});

/** The peg that starts in hole `i`, inside its jumps and its end. */
function Piece({ i }: { i: number }) {
  let piece: ComponentChildren = (
    <>
      <Peg />
      {WRONG.over !== i && (
        <g class="pegsg-red" data-during={WRONG_TAP}>
          <Peg class="is-dead" />
        </g>
      )}
    </>
  );
  // It is jumped over in the hole it stands in by then.
  let at = i;
  let gone: number | undefined;
  RIGHT.forEach((j, k) => {
    if (gone !== undefined) return;
    if (j.over === at) gone = tapOf(k);
    if (j.from !== at) return;
    at = j.to;
    piece = (
      <g class="pegsg-move" data-after={tapOf(k)} style={slide(j)}>
        {piece}
      </g>
    );
  });
  if (WRONG.from === i)
    piece = (
      <g class="pegsg-move" data-during={WRONG_TAP} style={slide(WRONG)}>
        {piece}
      </g>
    );
  if (WRONG.over === i)
    piece = (
      <g class="pegsg-gone" data-during={WRONG_TAP}>
        {piece}
      </g>
    );
  return (
    <g transform={`translate(${spot(B, i).x} 0)`}>
      <g class="pegsg-gone" data-after={gone}>
        {piece}
      </g>
    </g>
  );
}

function Board({ d, picked }: { d: PegsData; picked?: number }) {
  const b = boardOf(d);
  const ways = picked === undefined ? [] : waysFrom(b, b.pegs, picked);
  return (
    <svg class="pegsg-board" viewBox={viewOf(b)} aria-hidden="true">
      <Outline b={b} draw={() => <Hole />} />
      {ways.map((j) => (
        <Ring key={j.to} b={b} i={j.to} />
      ))}
      {b.pegs.map((on, i) => {
        const { x, y } = spot(b, i);
        return on ? (
          <g key={i} transform={`translate(${x} ${y})`}>
            <Peg />
          </g>
        ) : null;
      })}
    </svg>
  );
}

function Rule({ strip: { d, next, picked } }: { strip: Strip }) {
  // A tall board is drawn smaller, so that its row stays low.
  const cell = d.rows.length > 1 ? 11 : 15;
  return (
    <>
      <span style={{ width: `${(d.rows[0]?.length ?? 0) * cell}px` }}>
        <Board d={d} picked={picked} />
      </span>
      {next && (
        <>
          <svg class="pegsg-arrow" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M1.500 5H8.500M5.700 2.200L8.500 5L5.700 7.800" />
          </svg>
          <span style={{ width: `${(next.rows[0]?.length ?? 0) * cell}px` }}>
            <Board d={next} />
          </span>
        </>
      )}
    </>
  );
}

export default function PegsGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={RESTS}>
        <div class="pegsg-demo">
          <svg class="pegsg-board" viewBox={viewOf(B)} aria-hidden="true">
            <Outline b={B} draw={() => <Hole />} />
            {B.pegs.map((on, i) => (on ? <Piece key={i} i={i} /> : null))}
            {/* The first right jump goes over a peg drawn later: once more on
                top, until the next tap */}
            <g class="pegsg-top" data-during={tapOf(0)}>
              <Piece i={RIGHT[0]?.from ?? 0} />
            </g>
            {/* Where the hand goes: the holes, which stay put */}
            {B.pegs.map((on, i) =>
              on ? (
                <rect
                  key={i}
                  data-tap={`c${i}`}
                  x={i}
                  y={0}
                  width={1}
                  height={1}
                  fill="none"
                />
              ) : null,
            )}
          </svg>
          <span class="pegsg-undo" data-tap="undo" data-check-at>
            <Icon name="undo" size={18} />
          </span>
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, strip }) => (
          <li key={text.en}>
            <span class="pegsg-strip" aria-hidden="true">
              <Rule strip={strip} />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
