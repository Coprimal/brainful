import type { JSX } from "preact";
import { PYRAMID } from "../../../core/types/tetra-sim.ts";
import { TurnArrows } from "../../board/LayerSolid";
import {
  arrowsOf,
  behind,
  type Look,
  plus,
  pullsOf,
} from "../../board/layerShape.ts";
import { RuleRow, TurnSigns } from "../../help/IsoDemo";
import { LayerDemo, LayerPicture, PullArrow } from "../../help/LayerDemo";
import type { GuideProps } from "../registry";
import { FRAMES, placeAt, RULES, START, TEXT } from "./guide-data";
import { SHAPE } from "./logic.ts";
import { SKIN } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The tetra guide: the hand solves a pyramid after one wrong turn; under it
// the rules with a picture each.

const LOOK: Look = { angle: 30, tilt: 25 };
/** On the left side: the tip, the middle of the row under it, the middle of
 * the lowest layer, and at the left corner the middle of the row. */
const TIP = placeAt(3, [7, 1, 1, 0]);
const ROW = placeAt(3, [5, 2, 2, 0]);
const LOW = placeAt(3, [1, 4, 4, 0]);
const SIDE = placeAt(3, [2, 2, 5, 0]);

/** The way a finger pulls a sticker along, `off` over its side, so that what
 * turns stays in sight. */
function Pulled(props: { look: Look; on: number; grip: string; off: number }) {
  const { look, on, grip, off } = props;
  const at = SHAPE.stickers[on];
  const pull = pullsOf(SHAPE, look, on).find((p) => p.grip === grip);
  if (!at || !pull) return null;
  const { center, side } = at;
  const over = plus(center, SHAPE.sides[side]?.normal ?? [0, 0, 0], off);
  return (
    <PullArrow
      look={look}
      a={plus(over, pull.way, off ? 1 : 0)}
      b={plus(over, pull.way, off ? -1.4 : -2)}
      isLight
    />
  );
}

/** A solved pyramid with one part on its way. */
const Turning = ({ grip, on }: { grip: string; on: number }) => (
  <LayerPicture
    shape={SHAPE}
    skin={SKIN}
    s={PYRAMID.solved}
    look={LOOK}
    width={80}
    spin={{ grip, by: -30 }}
    over={(look) => <Pulled look={look} on={on} grip={grip} off={1.3} />}
  />
);

const Whole = ({ look, width }: { look: Look; width: number }) => (
  <LayerPicture
    shape={SHAPE}
    skin={SKIN}
    s={PYRAMID.solved}
    look={look}
    width={width}
  />
);

/** A sticker of each color as it is, seen from straight ahead. */
const Signs = () => (
  <svg
    class="tetrag-signs"
    aria-hidden="true"
    viewBox="-0.5 -0.5 3.4 0.85"
    width={84}
    height={21}
  >
    {[..."bcda"].map((color, i) => (
      <g
        key={color}
        class="layers__sticker"
        transform={`translate(${i * 0.8} 0)`}
        style={{ "--sticker": SKIN.colors[color] }}
      >
        <path class="tetrag-tile" d={SKIN.tile} />
        <g class="layers__sign">{SKIN.signs[color]}</g>
      </g>
    ))}
  </svg>
);

export default function TetraGuide({ locale }: GuideProps) {
  const rows: readonly (readonly [keyof typeof RULES, JSX.Element])[] = [
    ["tip", <Turning key="tip" grip="0t" on={TIP} />],
    ["row", <Turning key="row" grip="0r" on={ROW} />],
    ["low", <Turning key="low" grip="0b" on={LOW} />],
    ["corners", <Turning key="corners" grip="2r" on={SIDE} />],
    [
      "drag",
      <LayerPicture
        key="drag"
        shape={SHAPE}
        skin={SKIN}
        s={PYRAMID.solved}
        look={LOOK}
        width={72}
        marked={ROW}
        near={100}
        over={(look) => <Pulled look={look} on={ROW} grip="0r" off={0} />}
      />,
    ],
    [
      "tap",
      <LayerPicture
        key="tap"
        shape={SHAPE}
        skin={SKIN}
        s={START}
        look={LOOK}
        width={72}
        marked={ROW}
        near={100}
        over={(look) => (
          <TurnArrows arrows={arrowsOf(SHAPE, ROW)} look={look} />
        )}
      />,
    ],
    ["look", <TurnSigns key="look" />],
    [
      "back",
      <span key="back" class="tetrag-pair">
        <Whole look={behind(LOOK)} width={30} />
        <Whole look={LOOK} width={58} />
      </span>,
    ],
    ["signs", <Signs key="signs" />],
    ["done", <Whole key="done" look={LOOK} width={64} />],
  ];
  return (
    <div class="tetrag">
      <div class="demo">
        <LayerDemo
          shape={SHAPE}
          skin={SKIN}
          look={LOOK}
          frames={FRAMES}
          width={210}
        />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules isog-rules">
        {rows.map(([name, picture]) => (
          <RuleRow key={name} text={RULES[name][locale]}>
            {picture}
          </RuleRow>
        ))}
      </ul>
    </div>
  );
}
