import { TurnArrows } from "../../board/LayerSolid";
import {
  arrowsOf,
  behind,
  type Look,
  type Vec,
} from "../../board/layerShape.ts";
import { RuleRow, TurnSigns } from "../../help/IsoDemo";
import { LayerDemo, LayerPicture, PullArrow } from "../../help/LayerDemo";
import type { GuideProps } from "../registry";
import { CUBE, FRAMES, RULES, START, TEXT } from "./guide-data";
import { cubeOf, type FacesData, shapeOf } from "./logic.ts";
import { SKIN } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The faces guide: the hand solves a small cube after one wrong turn; under it
// the rules with a picture each.

const LOOK: Look = { angle: 30, tilt: 38 };
const SMALL = shapeOf(2);
const LARGE = shapeOf(3);
/** The front's upper left sticker of the small cube: a drag there turns the
 * top layer. */
const TOP_LEFT = CUBE.places.findIndex(
  (p) => p.axis === 1 && p.at.join("") === "011",
);

/** A drag along the front that takes the layer `z1` with it. */
const across = (z: number): { a: Vec; b: Vec } => ({
  a: [-1.5, 2.6, z],
  b: [1.5, 2.6, z],
});

/** A few stickers as they are, seen from straight ahead. */
const Signs = () => (
  <svg
    class="facesg-signs"
    aria-hidden="true"
    viewBox="-0.55 -0.55 3.1 2.1"
    width={66}
    height={45}
  >
    {[..."dabcfe"].map((color, i) => (
      <g
        key={color}
        class="layers__sticker"
        transform={`translate(${i % 3} ${Math.floor(i / 3)})`}
        style={{ "--sticker": SKIN.colors[color] }}
      >
        <path class="facesg-tile" d={SKIN.tile} />
        <g class="layers__sign">{SKIN.signs[color]}</g>
      </g>
    ))}
  </svg>
);

export default function FacesGuide({ locale, data }: GuideProps) {
  const isLarge = (data as FacesData | undefined)?.size !== 2;
  return (
    <div class="facesg">
      <div class="demo">
        <LayerDemo
          shape={SMALL}
          skin={SKIN}
          look={LOOK}
          frames={FRAMES}
          width={190}
        />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules isog-rules">
        <RuleRow text={RULES.drag[locale]}>
          <LayerPicture
            shape={SMALL}
            skin={SKIN}
            s={CUBE.solved}
            look={LOOK}
            width={72}
            spin={{ grip: "z1", by: -28 }}
            over={(look) => <PullArrow look={look} {...across(1)} />}
          />
        </RuleRow>
        <RuleRow text={RULES.tap[locale]}>
          <LayerPicture
            shape={SMALL}
            skin={SKIN}
            s={START}
            look={LOOK}
            width={66}
            marked={TOP_LEFT}
            near={84}
            over={(look) => (
              <TurnArrows arrows={arrowsOf(SMALL, TOP_LEFT)} look={look} />
            )}
          />
        </RuleRow>
        {isLarge && (
          <RuleRow text={RULES.middle[locale]}>
            <LayerPicture
              shape={LARGE}
              skin={SKIN}
              s={cubeOf(3).solved}
              look={LOOK}
              width={72}
              spin={{ grip: "z1", by: -28 }}
              over={(look) => <PullArrow look={look} {...across(0)} />}
            />
          </RuleRow>
        )}
        <RuleRow text={RULES.look[locale]}>
          <TurnSigns />
        </RuleRow>
        <RuleRow text={RULES.back[locale]}>
          <span class="facesg-pair">
            <LayerPicture
              shape={SMALL}
              skin={SKIN}
              s={CUBE.solved}
              look={behind(LOOK)}
              width={28}
            />
            <LayerPicture
              shape={SMALL}
              skin={SKIN}
              s={CUBE.solved}
              look={LOOK}
              width={56}
            />
          </span>
        </RuleRow>
        <RuleRow text={RULES.signs[locale]}>
          <Signs />
        </RuleRow>
        <RuleRow text={RULES.done[locale]} isWide={isLarge}>
          <LayerPicture
            shape={SMALL}
            skin={SKIN}
            s={CUBE.solved}
            look={LOOK}
            width={62}
          />
        </RuleRow>
      </ul>
    </div>
  );
}
