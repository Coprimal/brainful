import { useId } from "preact/hooks";
import type { Era, Place, State } from "../../../core/types/eras-sim.ts";
import { DELTA, type Dir, target } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { Hand, SignMark, Stage, useFrame } from "../../help/IsoDemo";
import { usePopover } from "../../help/usePopover";
import type { GuideProps } from "../registry";
import {
  BOARD,
  CRATES,
  LIMITS,
  pictureOf,
  type Rule,
  rulesOf,
  SHOTS,
  SHOWN,
  TEXT,
  WORDS,
} from "./guide-data";
import { facingOf } from "./logic.ts";
import { At, Ring, Scene, Walker } from "./Shapes.tsx";
// The paler other time, the walker's lean and the ring, as on the board
import "./view.css";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The Then and Now guide: a small board in its two times, drawn as in the game,
// where the hand first pushes a crate that a tree stops; then a picture of both
// times per rule, and a link to how crates move. In px, as the hand is.

type Lang = Pick<GuideProps, "locale">;

const ERAS = ["then", "now"] as const satisfies readonly Era[];

/** Room for the frame's line (px). */
const EDGE = 2;

const DEMO_CELL = 36;
const DEMO_GAP = 20;
/** Over the boards, for their words. */
const DEMO_TOP = 20;
const DEMO_W = BOARD.w * DEMO_CELL;

const RULE_CELL = 26;
const RULE_GAP = 18;
const RULE_W = SHOWN * RULE_CELL;

/**
 * One time of a room, its corner at `x`, `y`, `cell` px a cell; `from`, `cols`:
 * only these columns. `push`: a push that is refused, shown anew for each `n`.
 */
function Room({
  place,
  state,
  moves,
  era,
  cell,
  x,
  y = EDGE,
  from = 0,
  cols = place.w,
  push,
}: {
  place: Place;
  state: State;
  moves: string;
  era: Era;
  cell: number;
  x: number;
  y?: number;
  from?: number;
  cols?: number;
  push?: { dir: Dir; n: number };
}) {
  const clip = useId();
  const { w, h } = place;
  const isHere = era === state.era;
  // Where the walker is out of the picture, no time is the other one.
  const column = state.at % w;
  const isLit = isHere || column < from || column >= from + cols;
  const frame = { x: from, width: cols, height: h, rx: 0.16 };
  const [nx, ny] = push ? DELTA[push.dir] : [0, 0];
  return (
    <g
      class="eras__time"
      data-here={isLit ? "" : undefined}
      transform={`translate(${x} ${y}) scale(${cell}) translate(${-from} 0)`}
    >
      <clipPath id={clip}>
        <rect {...frame} />
      </clipPath>
      <g clip-path={`url(#${clip})`}>
        <rect class="bf-bg" width={w} height={h} />
        <g class="bf-lines">
          {Array.from({ length: w - 1 }, (_, i) => (
            <line key={`x${i}`} x1={i + 1} x2={i + 1} y2={h} />
          ))}
          {Array.from({ length: h - 1 }, (_, i) => (
            <line key={`y${i}`} x2={w} y1={i + 1} y2={i + 1} />
          ))}
        </g>
        <g class="eras-under">
          <WallBlocks board={{ w, h, walls: place.cells.map(isWall) }} />
        </g>
        <g class="eras-room">
          <Scene
            place={place}
            state={state}
            era={era}
            shaken={
              push && isHere
                ? { n: push.n, cell: target(w, h, state.at, push.dir) }
                : null
            }
          />
        </g>
        <At i={state.at} w={w}>
          <g class={isHere ? "eras-shown" : "eras-shown is-on"}>
            <Ring />
          </g>
          <g class={isHere ? "eras-shown is-on" : "eras-shown"}>
            <g
              key={push?.n ?? 0}
              class={push ? "eras-lean" : undefined}
              style={{ "--nx": String(nx), "--ny": String(ny) }}
            >
              <Walker dir={facingOf(moves)} />
            </g>
          </g>
        </At>
      </g>
      <rect class="bf-outline" {...frame} />
    </g>
  );
}

const isWall = (c: string) => c === "#";

/** The "no" mark between a crate and what stops it, at `x`, `y` px. */
const No = ({ x, y, size }: { x: number; y: number; size: number }) => (
  <SignMark
    sign={{ kind: "no", at: 0, z: 0 }}
    at={() => ({ x, y })}
    size={size}
  />
);

function Demo({ locale }: Lang) {
  const i = useFrame(SHOTS);
  const f = SHOTS[i];
  if (!f) return null;
  const left = (era: Era) => EDGE + (era === "now" ? DEMO_W + DEMO_GAP : 0);
  const spot = (x: number, y: number) => ({
    x: left(f.on) + ((f.tap % BOARD.w) + x) * DEMO_CELL,
    y: DEMO_TOP + (Math.floor(f.tap / BOARD.w) + y) * DEMO_CELL,
  });
  return (
    <Stage solved={f.solved}>
      <svg
        class={f.isDown ? "erasg-demo is-down" : "erasg-demo"}
        viewBox={`0 0 ${2 * (DEMO_W + EDGE) + DEMO_GAP} ${DEMO_TOP + BOARD.h * DEMO_CELL + EDGE}`}
        aria-hidden="true"
      >
        {ERAS.map((era) => (
          <g key={era}>
            <text
              class={era === f.state.era ? "erasg-word is-here" : "erasg-word"}
              x={left(era)}
              y={DEMO_TOP - 7}
            >
              {WORDS[era][locale]}
            </text>
            <Room
              place={BOARD}
              state={f.state}
              moves={f.moves}
              era={era}
              cell={DEMO_CELL}
              x={left(era)}
              y={DEMO_TOP}
              push={f.stuck ? { dir: f.stuck as Dir, n: i } : undefined}
            />
          </g>
        ))}
        {f.stuck && <No {...spot(1, 0.5)} size={0.75} />}
        {/* Low on the cell, so what stands there stays in sight */}
        <Hand p={spot(0.5, 0.62)} isBack={i === 0} />
      </svg>
    </Stage>
  );
}

/** A rule's cells in both times, the past first. */
function Strip({ rule }: { rule: Rule }) {
  const { place, state } = pictureOf(rule);
  const [w, h] = [2 * (RULE_W + EDGE) + RULE_GAP, RULE_CELL + 2 * EDGE];
  return (
    <svg class="erasg-strip" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {ERAS.map((era, k) => (
        <Room
          key={era}
          place={place}
          state={state}
          moves={rule.moves}
          era={era}
          cell={RULE_CELL}
          x={EDGE + k * (RULE_W + RULE_GAP)}
          from={rule.from}
          cols={SHOWN}
        />
      ))}
      {rule.refused && (
        <No x={EDGE + RULE_W + RULE_GAP + RULE_CELL} y={h / 2} size={0.6} />
      )}
      <path
        class="erasg-arrow"
        d="M-4.500 0H4.500M1 -3.500L4.500 0L1 3.500"
        transform={`translate(${w / 2} ${h / 2})`}
      />
    </svg>
  );
}

/** A link that opens what most players know: what a crate never does. */
function Crates({ locale }: Lang) {
  const { open, toggle, button, pop } = usePopover();
  const id = useId();
  const [w, h] = [3 * RULE_CELL + 2 * EDGE, RULE_CELL + 2 * EDGE];
  return (
    <div class="erasg-crates">
      <button
        ref={button}
        type="button"
        class="erasg-more"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        {CRATES[locale]}
      </button>
      {open && (
        <div ref={pop} id={id} class="help-pop">
          <ul class="guide-rules">
            {LIMITS.map((limit) => (
              <li key={limit.row}>
                <svg
                  class="erasg-limit"
                  viewBox={`0 0 ${w} ${h}`}
                  aria-hidden="true"
                >
                  <Room
                    {...pictureOf(limit)}
                    moves={limit.moves}
                    era="now"
                    cell={RULE_CELL}
                    x={EDGE}
                    cols={3}
                  />
                  {limit.refused && (
                    <No x={EDGE + 2 * RULE_CELL} y={h / 2} size={0.6} />
                  )}
                </svg>
                <span>{limit.text[locale]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function ErasGuide({ locale, data }: GuideProps) {
  return (
    <>
      <div class="demo erasg">
        <Demo locale={locale} />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <div>
        <p class="erasg-head" aria-hidden="true">
          {ERAS.map((era) => (
            <span key={era}>{WORDS[era][locale]}</span>
          ))}
        </p>
        <ul class="guide-rules">
          {rulesOf(data).map((rule) => (
            <li key={rule.text.en}>
              <Strip rule={rule} />
              <span>{rule.text[locale]}</span>
            </li>
          ))}
        </ul>
      </div>
      <Crates locale={locale} />
    </>
  );
}
