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
  TURN,
} from "./guide-data";
import { heldBack } from "./logic.ts";
import { itemsOf, topOf, under } from "./Shapes.tsx";

export { KEYS as keys } from "./guide-data";

// The Twins guide: a small board drawn as in the game. The hand first taps a
// block that is too high for everyone, then takes them to the edge, where one
// climbs the other; then a picture per rule.

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i];
  if (!f) return null;
  const { state, dir, tap, isStuck } = f;
  const [x, y] = [tap % BOARD.w, Math.floor(tap / BOARD.w)];
  const z = BOARD.ground[tap] ?? 0;
  const who = isStuck
    ? state.walkers.map(() => true)
    : heldBack(BOARD, FRAMES[i - 1]?.state ?? null, f.moves);
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={BOARD.w}
        h={BOARD.h}
        top={topOf(BOARD)}
        items={itemsOf(BOARD, state, dir, i > 0 ? { who, n: i } : null)}
        mark={under(state)}
        scale={0.7}
        over={(at) => (
          <>
            {isStuck && (
              <SignMark
                sign={{ kind: "no", at: x, z }}
                at={(a, b, c) => at(a, b + y, c)}
              />
            )}
            {/* On the front of the cell, clear of what stands there. */}
            <Hand p={at(x + 0.75, y + 0.8, z)} isBack={i === 0} />
          </>
        )}
      />
    </Stage>
  );
}

function Strip({ rule }: { rule: Rule }) {
  const stage = pictureOf(rule);
  return (
    <IsoPicture
      w={stage.w}
      h={stage.h}
      top={topOf(stage)}
      items={itemsOf(stage, rule, "R")}
      scale={0.47}
      over={(at) =>
        rule.signs.map((sign, i) => (
          <SignMark key={i} sign={sign} at={at} size={1.25} />
        ))
      }
    />
  );
}

export default function TwinsGuide({ locale }: GuideProps) {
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
        <RuleRow text={TURN[locale]} isWide>
          <TurnSigns />
        </RuleRow>
      </ul>
    </>
  );
}
