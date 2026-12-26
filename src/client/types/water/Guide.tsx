import {
  heightOf,
  MAX_WATER,
  type Pool,
} from "../../../core/types/water-sim.ts";
import { IsoPicture } from "../../board/IsoPicture";
import { Gauge } from "../../board/parts/gauge";
import {
  Hand,
  RuleRow,
  SignMark,
  Stage,
  TurnSigns,
  useFrame,
} from "../../help/IsoDemo";
import type { GuideProps } from "../registry";
import {
  BOARD,
  FRAMES,
  GAUGE,
  RULES,
  type Rule,
  TEXT,
  TURN_BOARD,
} from "./guide-data";
import { itemsOf, topOf, under } from "./Shapes.tsx";

export { KEYS as keys } from "./guide-data";

// The Water Level guide: a small board drawn as in the game. The hand first
// taps a block that is too high, then lets the water carry the walker up to it;
// then a picture per rule.

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i];
  if (!f) return null;
  const { state, dir, lean, turns } = f;
  const [x, y] = [f.at % BOARD.w, Math.floor(f.at / BOARD.w)];
  const z = heightOf(BOARD, f.at, state.water);
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={BOARD.w}
        h={BOARD.h}
        top={topOf(BOARD)}
        items={itemsOf(BOARD, state, dir, {
          bump: lean ? { dir: lean, n: i } : null,
          turns,
        })}
        mark={under(BOARD, state)}
        scale={0.7}
        over={(at) => (
          <>
            {lean && <SignMark sign={{ kind: "no", at: x, z }} at={at} />}
            {/* On the front of the cell, clear of what stands there. */}
            <Hand p={at(x + 0.75, y + 0.8, z)} isBack={i === 0} />
          </>
        )}
      />
    </Stage>
  );
}

function Strip({ rule }: { rule: Rule }) {
  const items = [...rule.items];
  const ground = [...rule.ground].map(Number);
  const gems = items.flatMap((c, i) => (c === "G" ? [i] : []));
  const { at, water } = rule;
  const flag = items.indexOf("F");
  const pool: Pool = {
    w: 3,
    h: 1,
    ground,
    items,
    start: at,
    flag,
    gems,
    water,
  };
  return (
    <IsoPicture
      w={3}
      h={1}
      top={topOf(pool)}
      items={itemsOf(pool, { at, water, left: gems }, "R")}
      scale={0.47}
      over={(at) =>
        rule.signs.map((sign, i) => (
          <SignMark key={i} sign={sign} at={at} size={1.25} />
        ))
      }
    />
  );
}

export default function WaterGuide({ locale }: GuideProps) {
  return (
    <>
      <div class="demo">
        <Demo />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules isog-rules">
        {RULES.map((rule) => (
          <RuleRow key={rule.text.en} text={rule.text[locale]}>
            <Strip rule={rule} />
          </RuleRow>
        ))}
        <RuleRow text={GAUGE[locale]}>
          <Gauge water={1} max={MAX_WATER} />
        </RuleRow>
        <RuleRow text={TURN_BOARD[locale]} isWide>
          <TurnSigns />
        </RuleRow>
      </ul>
    </>
  );
}
