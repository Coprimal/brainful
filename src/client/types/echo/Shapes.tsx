import {
  cellsAt,
  isDoor,
  isOpen,
  type Place,
  type Play,
} from "../../../core/types/echo-sim.ts";
import { DELTA, type Dir } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { spotsOf } from "./logic.ts";
import "./shapes.css";

// The drawings of Past Self, shared by the view and the guide, in cell units
// (a cell spans 0..1). A plate and its doors share a color and a letter.

/** The color of a plate and its doors: sets --echo-key for all inside. */
export const keyClass = (letter: string) => `echo-k-${letter.toLowerCase()}`;

/** The letter, which makes room in the corner for whoever stands there. */
function Letter({ char, isAside }: { char: string; isAside: boolean }) {
  return (
    <g class={isAside ? "echo-letter is-aside" : "echo-letter"}>
      <circle r={0.23} />
      <text>{char}</text>
    </g>
  );
}

/** A plate: raised, and flat in its rim while somebody stands on it. */
export function Plate({ char, isDown }: { char: string; isDown: boolean }) {
  return (
    <g class={`echo-plate ${keyClass(char)}${isDown ? " is-down" : ""}`}>
      <circle class="echo-plate__rim" cx={0.5} cy={0.52} r={0.42} />
      <circle class="echo-plate__top" cx={0.5} cy={0.46} r={0.38} />
      <Letter char={char} isAside={isDown} />
    </g>
  );
}

/** A door of two leaves that slide to the sides. */
export function Door({
  char,
  isOpen: isWide,
  isAside,
}: {
  char: string;
  isOpen: boolean;
  isAside: boolean;
}) {
  return (
    <g class={`echo-door ${keyClass(char)}${isWide ? " is-open" : ""}`}>
      <rect
        class="echo-door__sill"
        x={0.04}
        y={0.04}
        width={0.92}
        height={0.92}
        rx={0.12}
      />
      <rect
        class="echo-door__leaf"
        x={0.05}
        y={0.05}
        width={0.45}
        height={0.9}
        rx={0.08}
      />
      <rect
        class="echo-door__leaf is-right"
        x={0.5}
        y={0.05}
        width={0.45}
        height={0.9}
        rx={0.08}
      />
      <Letter char={char} isAside={isAside} />
    </g>
  );
}

/** Where every self begins. */
export const Start = () => (
  <circle class="echo-start" cx={0.5} cy={0.5} r={0.37} />
);

export function Flag() {
  return (
    <g class="echo-flag">
      <circle class="echo-flag__disc" cx={0.5} cy={0.5} r={0.38} />
      <path d="M0.4 0.25V0.77" />
      <path class="echo-flag__cloth" d="M0.42 0.25L0.71 0.37L0.42 0.49Z" />
    </g>
  );
}

/**
 * Self `no`, its middle at 0, 0. The current one is a full color and has eyes,
 * which look the way it last went; a past one is pale and has its number.
 */
export function Figure({
  no,
  isPast,
  dir,
}: {
  no: number;
  isPast: boolean;
  dir: Dir;
}) {
  const [dx, dy] = DELTA[dir];
  return (
    <g class={isPast ? "echo-self is-past" : "echo-self"}>
      <circle class="echo-self__body" r={0.33} />
      <g class="echo-self__eyes">
        <g style={{ transform: `translate(${dx * 0.09}px, ${dy * 0.09}px)` }}>
          <circle cx={-0.1} cy={-0.02} r={0.062} />
          <circle cx={0.1} cy={-0.02} r={0.062} />
        </g>
      </g>
      <text class="echo-self__no">{no}</text>
    </g>
  );
}

/**
 * The step refused last: self `self` leans that way and the door at `cell`, if
 * there is one, shakes; anew for each `n`. It stays after that, as taking it
 * away would draw both anew and cut off how they move.
 */
export type Refused = { dir: Dir; self: number; cell: number; n: number };

/**
 * The room at the end of `play`, as the current self sees it, with all selves.
 * Every one is there from the first tick on, unseen, so that going back to the
 * start of time turns a self into a past one and brings in the next. `isMarked`
 * puts a ring round the current self.
 */
export function Scene({
  place,
  play,
  dir,
  refused,
  isMarked,
}: {
  place: Place;
  play: Play;
  dir: Dir;
  refused?: Refused | null;
  isMarked?: boolean;
}) {
  const { w, h, cells, start, flag, selves } = place;
  const at = cellsAt(play);
  const spots = spotsOf(place, at);
  const now = play.past.length;
  const [nx, ny] = refused ? DELTA[refused.dir] : [0, 0];
  const on = (i: number) => `translate(${i % w} ${Math.floor(i / w)})`;
  return (
    <>
      <WallBlocks board={{ w, h, walls: cells.map((c) => c === "#") }} />
      <g transform={on(start)}>
        <Start />
      </g>
      <g transform={on(flag)}>
        <Flag />
      </g>
      {cells.map((char, i) => {
        const isTaken = at.includes(i);
        if (/[a-c]/.test(char))
          return (
            <g key={i} transform={on(i)}>
              <Plate char={char} isDown={isTaken} />
            </g>
          );
        if (!isDoor(place, i)) return null;
        return (
          <g key={i} transform={on(i)}>
            <g
              key={i === refused?.cell ? refused.n : 0}
              class={i === refused?.cell ? "echo-shake" : undefined}
            >
              <Door
                char={char}
                isOpen={isOpen(place, at, i)}
                isAside={isTaken}
              />
            </g>
          </g>
        );
      })}
      {/* By the self's own number, so the current one is on top */}
      {Array.from({ length: selves }, (_, k) => {
        const spot = spots[k] ?? spotsOf(place, [start])[0];
        const isLeaning = k === refused?.self;
        return (
          <g
            key={k}
            class={k > now ? "echo-at is-unborn" : "echo-at"}
            style={{
              transform: `translate(${spot?.x}px, ${spot?.y}px) scale(${spot?.scale})`,
            }}
          >
            <circle
              class={
                k === now && isMarked ? "echo-marked is-on" : "echo-marked"
              }
              r={0.42}
            />
            <g
              key={isLeaning ? refused.n : 0}
              class={isLeaning ? "echo-lean" : undefined}
              style={{ "--nx": String(nx), "--ny": String(ny) }}
            >
              <Figure no={k + 1} isPast={k < now} dir={dir} />
            </g>
          </g>
        );
      })}
    </>
  );
}
