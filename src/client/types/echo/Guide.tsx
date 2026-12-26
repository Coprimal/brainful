import { useId } from "preact/hooks";
import type { Place, Play } from "../../../core/types/echo-sim.ts";
import { DELTA } from "../../board/steps";
import { Hand, SignMark, Stage, useFrame } from "../../help/IsoDemo";
import { usePopover } from "../../help/usePopover";
import type { GuideProps } from "../registry";
import {
  BOARD,
  BUTTONS,
  CAST,
  type Key,
  LAST,
  LIMITS,
  MORE,
  type Picture,
  pictureOf,
  ROUNDS,
  type Rule,
  rulesOf,
  SHOTS,
  TEXT,
} from "./guide-data";
import { facingOf, stripsOf } from "./logic.ts";
import {
  Figure,
  Flag,
  keyClass,
  Plate,
  type Refused,
  Scene,
} from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The Past Self guide: who you are and what a copy is; then a small board with its two buttons, drawn as in the
// game, where the hand first tries a shut door, then walks onto the plate,
// starts round 2 and lets the copy hold the door; then a picture per rule, and a
// link to the finer points. In px, as the hand is.

type Lang = Pick<GuideProps, "locale">;

/** Room for the frame's line (px). */
const EDGE = 2;

const DEMO_CELL = 64;
const DEMO_W = BOARD.w * DEMO_CELL + 2 * EDGE;
const BUTTON_Y = DEMO_CELL + 2 * EDGE + 12;
const BUTTON_H = 44;
/** Room over the board for the round. */
const HEAD_H = 26;
/** Each button from its left to its right side; the longer words have more room. */
const BUTTON_X: Record<Key, readonly [number, number]> = {
  W: [1, 61],
  B: [69, DEMO_W - 1],
};

const RULE_CELL = 30;
const RULE_GAP = 18;
const RULE_W = 4 * (RULE_CELL + EDGE) + RULE_GAP - 2 * EDGE;

/**
 * A row of the game, its corner at `x`, `EDGE`, `cell` px a cell; `from`,
 * `cols`: only these columns.
 */
function Room({
  place,
  play,
  moves,
  cell,
  x = EDGE,
  from = 0,
  cols = place.w,
  refused,
}: {
  place: Place;
  play: Play;
  moves: string;
  cell: number;
  x?: number;
  from?: number;
  cols?: number;
  refused?: Refused;
}) {
  const clip = useId();
  const { w, h } = place;
  const frame = { x: from, width: cols, height: h, rx: 0.16 };
  return (
    <g
      transform={`translate(${x} ${EDGE}) scale(${cell}) translate(${-from} 0)`}
    >
      <clipPath id={clip}>
        <rect {...frame} />
      </clipPath>
      <g clip-path={`url(#${clip})`}>
        <rect class="bf-bg" width={w} height={h} />
        <g class="bf-lines">
          {Array.from({ length: w - 1 }, (_, i) => (
            <line key={i} x1={i + 1} x2={i + 1} y2={h} />
          ))}
        </g>
        <Scene
          place={place}
          play={play}
          dir={facingOf(moves)}
          refused={refused}
        />
      </g>
      <rect class="bf-outline" {...frame} />
    </g>
  );
}

/** The "no" mark at `x`, `y` px, between a self and what stops it. */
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
  const { tap, play, moves } = f;
  const pressed = f.isDown ? tap : null;
  const finger =
    typeof tap === "number"
      ? // Low on the cell, so what stands there stays in sight
        { x: EDGE + (tap + 0.5) * DEMO_CELL, y: EDGE + 0.62 * DEMO_CELL }
      : {
          x: (BUTTON_X[tap][0] + BUTTON_X[tap][1]) / 2,
          y: BUTTON_Y + 0.6 * BUTTON_H,
        };
  // As on the board: only once there is something to go back from, and a self
  // left to go on with.
  const canGoBack = play.past.length === 0 && play.walk.length > 1;
  return (
    <Stage solved={f.solved}>
      <svg
        class={f.isDown ? "echog-demo is-down" : "echog-demo"}
        viewBox={`0 ${-HEAD_H} ${DEMO_W} ${HEAD_H + BUTTON_Y + BUTTON_H + 1}`}
        aria-hidden="true"
      >
        <text class="echog-round" x={1} y={-HEAD_H / 2 - 2}>
          {ROUNDS[play.past.length]?.[locale]}
        </text>
        <Room
          place={BOARD}
          play={play}
          moves={moves}
          cell={DEMO_CELL}
          refused={f.refused && { ...f.refused, n: 1 }}
        />
        {(["W", "B"] as const).map((key) => {
          const [left, right] = BUTTON_X[key];
          const isOff = key === "B" && !canGoBack;
          return (
            <g
              key={key}
              class={`echog-button${pressed === key ? " is-down" : ""}${isOff ? " is-off" : ""}`}
            >
              <rect
                x={left}
                y={BUTTON_Y}
                width={right - left}
                height={BUTTON_H}
                rx={8}
              />
              <text x={(left + right) / 2} y={BUTTON_Y + BUTTON_H / 2}>
                {
                  (key === "B" && play.past.length > 0 ? LAST : BUTTONS[key])[
                    locale
                  ]
                }
              </text>
            </g>
          );
        })}
        {f.stuck && <No x={EDGE + 2 * DEMO_CELL} y={EDGE + 14} size={0.95} />}
        <Hand p={finger} isBack={i === 0} />
      </svg>
    </Stage>
  );
}

/** A picture's cells and its marks, its left side at `x` px. */
function Cells({ picture, x = EDGE }: { picture: Picture; x?: number }) {
  const { place, play } = pictureOf(picture);
  const { moves, from, cols, refused } = picture;
  const at = (play.walk.at(-1) as number) - from + 0.5;
  const mid = EDGE + RULE_CELL / 2;
  return (
    <>
      <Room {...{ place, play, moves, from, cols, x }} cell={RULE_CELL} />
      {refused && (
        <No
          x={x + (at + DELTA[refused][0] / 2) * RULE_CELL}
          y={mid}
          size={0.6}
        />
      )}
    </>
  );
}

const RULE_H = RULE_CELL + 2 * EDGE;

/** A rule's picture; of two, an arrow leads from what was to what is. */
function Strip({ pictures, isStrip }: Rule) {
  const [first, second] = pictures as [Picture, Picture?];
  return (
    <svg
      class="echog-strip"
      viewBox={`0 0 ${RULE_W} ${RULE_H}`}
      aria-hidden="true"
    >
      {isStrip ? <Clock picture={first} /> : <Cells picture={first} />}
      {second && (
        <>
          <path
            class="echog-arrow"
            d="M-4.500 0H4.500M1 -3.500L4.500 0L1 3.500"
            transform={`translate(${RULE_W / 2} ${RULE_H / 2})`}
          />
          <Cells picture={second} x={RULE_W - EDGE - second.cols * RULE_CELL} />
        </>
      )}
    </svg>
  );
}

const SLOT = 19;
const SLOTS = 6;
const TRACK_X = 26;
const TRACK_H = 16;

/** The strip of self 1 as under the board, with the mark for now. */
function Clock({ picture }: { picture: Picture }) {
  const clip = useId();
  const { place, play } = pictureOf(picture);
  const strip = stripsOf(place, play)[0];
  const y = (RULE_H - TRACK_H) / 2;
  const x = (tick: number) => TRACK_X + tick * SLOT;
  if (!strip) return null;
  return (
    <>
      <g class="echog-no" transform={`translate(10 ${RULE_H / 2})`}>
        <circle r={8.25} />
        <text>1</text>
      </g>
      <clipPath id={clip}>
        <rect x={x(0)} y={y} width={SLOTS * SLOT} height={TRACK_H} rx={4} />
      </clipPath>
      <g clip-path={`url(#${clip})`}>
        <rect
          class="echog-walk"
          x={x(0)}
          y={y}
          width={SLOTS * SLOT}
          height={TRACK_H}
        />
        {strip.stands.map(({ plate, from, to }) => (
          <g key={from} class={`echog-stand ${keyClass(plate)}`}>
            <rect
              x={x(from)}
              y={y}
              width={((to ?? strip.end) - from + 1) * SLOT}
              height={TRACK_H}
            />
            {/* It stands there for ever, long after its last step */}
            {to === null && (
              <rect
                class="is-after"
                x={x(strip.end + 1)}
                y={y}
                width={(SLOTS - 1 - strip.end) * SLOT}
                height={TRACK_H}
              />
            )}
            <text x={x(from + 0.5)} y={RULE_H / 2}>
              {plate}
            </text>
          </g>
        ))}
        {Array.from({ length: SLOTS - 1 }, (_, i) => (
          <path key={i} class="echog-tick" d={`M${x(i + 1)} ${y}v${TRACK_H}`} />
        ))}
      </g>
      <rect
        class="echog-now"
        x={x(play.walk.length - 1) - 1}
        y={y - 3}
        width={SLOT + 2}
        height={TRACK_H + 6}
        rx={5}
      />
    </>
  );
}

const CAST_CELL = 40;
const CAST_W = 104;

/** You and your copy, each on the way to where it goes: the flag, the plate. */
function Cast({ locale }: Lang) {
  return (
    <ul class="echog-cast">
      {(["you", "copy"] as const).map((who) => (
        <li key={who}>
          <svg viewBox={`0 0 ${CAST_W} ${CAST_CELL}`} aria-hidden="true">
            <g transform={`translate(20 20) scale(${CAST_CELL * 1.2})`}>
              <Figure no={1} isPast={who === "copy"} dir="R" />
            </g>
            <path
              class="echog-arrow"
              d="M-7 0H7M2.500 -4.500L7 0L2.500 4.500"
              transform={`translate(${CAST_W / 2 - 1} ${CAST_CELL / 2})`}
            />
            <g
              transform={`translate(${CAST_W - CAST_CELL} 0) scale(${CAST_CELL})`}
            >
              {who === "you" ? <Flag /> : <Plate char="a" isDown={false} />}
            </g>
          </svg>
          <p>
            <strong>{CAST[who].name[locale]}</strong>
            {CAST[who].text[locale]}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** A link that opens the finer points. */
function More({ locale }: Lang) {
  const { open, toggle, button, pop } = usePopover();
  const id = useId();
  return (
    <div class="echog-more">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        {MORE[locale]}
      </button>
      {open && (
        <div ref={pop} id={id} class="help-pop">
          <ul class="guide-rules">
            {LIMITS.map(({ text, picture }) => (
              <li key={text.en}>
                <svg
                  class="echog-limit"
                  viewBox={`0 0 ${3 * RULE_CELL + 2 * EDGE} ${RULE_H}`}
                  aria-hidden="true"
                >
                  <Cells picture={picture} />
                </svg>
                <span>{text[locale]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function EchoGuide({ locale, data }: GuideProps) {
  return (
    <>
      <Cast locale={locale} />
      <div class="demo echog">
        <Demo locale={locale} />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules">
        {rulesOf(data).map((rule) => (
          <li key={rule.text.en}>
            <Strip {...rule} />
            <span>{rule.text[locale]}</span>
          </li>
        ))}
      </ul>
      <More locale={locale} />
    </>
  );
}
