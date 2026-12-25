import { heightsOf } from "../../../core/types/wheel-sim.ts";
import { IsoPicture } from "../../board/IsoPicture";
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
  pictureOf,
  RULES,
  type Rule,
  TEXT,
  TURN_BOARD,
} from "./guide-data";
import { itemsOf, topOf, under } from "./Shapes.tsx";

export { KEYS as keys } from "./guide-data";

// The Turntable guide: a small board drawn as in the game. The hand first tries
// to climb a block that is too high, then rides across on an arm; then a picture
// per rule.

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i];
  if (!f) return null;
  const { state, dir, lean, isPress } = f;
  const [x, y] = [f.at % BOARD.w, Math.floor(f.at / BOARD.w)];
  const z = heightsOf(BOARD, state.turns)[f.at] ?? 0;
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={BOARD.w}
        h={BOARD.h}
        top={topOf(BOARD)}
        items={itemsOf(BOARD, state, dir, lean ? { dir: lean, n: i } : null)}
        mark={under(BOARD, state)}
        scale={0.7}
        over={(at) => (
          <>
            {lean && (
              <SignMark
                sign={{ kind: "no", at: x, z }}
                at={(a, b, c) => at(a, b + y, c)}
              />
            )}
            {/* Else on the front of the cell, clear of what stands there. */}
            <Hand
              p={isPress ? at(x + 0.5, y + 0.5, z) : at(x + 0.75, y + 0.8, z)}
              isBack={i === 0}
            />
          </>
        )}
      />
    </Stage>
  );
}

function Strip({ rule }: { rule: Rule }) {
  const hall = pictureOf(rule);
  const state = {
    at: rule.at,
    turns: hall.wheels.map(() => 0),
    left: hall.gems,
  };
  const items = itemsOf(hall, state, rule.dir);
  return (
    <IsoPicture
      w={hall.w}
      h={hall.h}
      top={topOf(hall)}
      items={rule.at < 0 ? items.slice(0, -1) : items}
      scale={hall.h > 1 ? 0.37 : 0.47}
      over={(at) =>
        rule.signs.map(({ y, ...sign }, i) => (
          <SignMark
            key={i}
            sign={sign}
            at={(a, b, c) => at(a, b + y, c)}
            size={1.25}
          />
        ))
      }
    />
  );
}

export default function WheelGuide({ locale }: GuideProps) {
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
        <RuleRow text={TURN_BOARD[locale]}>
          <TurnSigns />
        </RuleRow>
      </ul>
    </>
  );
}
