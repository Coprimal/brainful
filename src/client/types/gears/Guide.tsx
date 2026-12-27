import { useMemo, useRef, useState } from "preact/hooks";
import type { GearsData } from "../../../core/types/gears-sim.ts";
import { Finger, RuleRow, Stage, useFrame } from "../../help/IsoDemo";
import { prefersStill } from "../../help/script";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import {
  DEMO_HEIGHT,
  DEMO_WIDTH,
  FIELD,
  FRAMES,
  MACHINES,
  PLACES,
  type Rule,
  rulesOf,
} from "./guide-data";
import { isWon, runOf } from "./logic";
import { placesOf } from "./places";
import { Scene, Sleeper, useMotion } from "./Shapes.tsx";
import "../../help/help.css";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The Gears guide: a small board whose bell the hand first turns the wrong way
// and then the right one, below it the goal and a picture per rule, only for
// what the open level has. The gears really turn, as on the board.

/** The demo's width in px, and px per board unit. */
const DEMO_PX = 180;
const PX = DEMO_PX / DEMO_WIDTH;

function Demo() {
  const [calm] = useState(prefersStill);
  const svg = useRef<SVGSVGElement>(null);
  const { board, hand, held } = FRAMES[useFrame(FRAMES)];
  const isDone = isWon(board);
  // Once let go: the bell turns against its arrow.
  const isWrong = !held && !isDone && runOf(board).ways[1] !== 0;
  useMotion(svg, board, !calm, isDone);
  return (
    <Stage>
      <div class="gearsg" style={{ width: `${DEMO_PX}px` }}>
        <svg
          ref={svg}
          class="gears-scene gearsg__board"
          viewBox={`0 0 ${DEMO_WIDTH} ${DEMO_HEIGHT}`}
          aria-hidden="true"
        >
          <Scene
            {...{ board, held }}
            places={PLACES}
            chosen={held?.gear}
            top={held?.gear}
            isStill={calm}
            ground={
              <>
                <rect
                  class="gears-tray"
                  width={DEMO_WIDTH}
                  height={DEMO_HEIGHT}
                  rx={7}
                />
                <path
                  class="gears-field"
                  d={`M${FIELD} 0H7a7 7 0 0 0 -7 7V${DEMO_HEIGHT - 7}a7 7 0 0 0 7 7H${FIELD}Z`}
                />
                <path class="gears-floor" d={`M${FIELD} 0V${DEMO_HEIGHT}`} />
              </>
            }
          />
        </svg>
        <span
          class={`demo-check${isWrong ? " is-on is-wrong" : isDone ? " is-on" : ""}`}
        >
          <span class="demo-check__badge">
            <Icon name={isDone ? "check" : "close"} size={22} />
          </span>
        </span>
        <Finger x={hand[0] * PX} y={hand[1] * PX} isDown={!!held} />
      </div>
    </Stage>
  );
}

/** What of each machine is seen (board units), and its px per unit. */
const BOXES = {
  goal: { box: [9, 9, 102, 54], px: 0.78 },
  touch: { box: [9, 9, 102, 54], px: 0.78 },
  jam: { box: [9, 9, 102, 96], px: 0.6 },
} as const;

function Machine({ of }: { of: keyof typeof MACHINES }) {
  const [calm] = useState(prefersStill);
  const svg = useRef<SVGSVGElement>(null);
  const board = MACHINES[of];
  const { box, px } = BOXES[of];
  useMotion(svg, board, !calm);
  return (
    <svg
      ref={svg}
      class={`gears-scene${of === "jam" ? "" : " gearsg-driven"}`}
      viewBox={box.join(" ")}
      width={box[2] * px}
      aria-hidden="true"
    >
      <Scene
        board={board}
        places={{ ...placesOf(board.data), tray: [] }}
        ground={<g />}
        isStill={calm || of === "touch"}
      />
    </svg>
  );
}

const Asleep = () => (
  <svg
    class="gears-scene"
    viewBox="-39 -39 78 78"
    width={52}
    aria-hidden="true"
  >
    <Sleeper r={3} />
  </svg>
);

const Picture = ({ of }: Pick<Rule, "of">) =>
  of === "still" ? <Asleep /> : <Machine of={of} />;

export default function GearsGuide({ locale, data }: GuideProps) {
  const rules = useMemo(() => rulesOf(data as GearsData | undefined), [data]);
  return (
    <>
      <Demo />
      <ul class="guide-rules isog-rules">
        {rules.map(({ of, text }, i) => (
          // The goal has the row for itself when the others are in pairs.
          <RuleRow
            key={of}
            text={text[locale]}
            isWide={i === 0 && rules.length % 2 === 1}
          >
            <Picture of={of} />
          </RuleRow>
        ))}
      </ul>
    </>
  );
}
