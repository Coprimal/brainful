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

// The On Rails guide: a small board drawn as in the game. The hand first taps a
// block while the walker stands on its rail, then steps onto it and rides; then
// a picture per rule.

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i];
  if (!f) return null;
  const { state, dir, bump, z } = f;
  const [x, y] = [f.at % BOARD.w, Math.floor(f.at / BOARD.w)];
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={BOARD.w}
        h={BOARD.h}
        top={topOf(BOARD)}
        items={itemsOf(BOARD, state, dir, bump ? { letter: bump, n: i } : null)}
        mark={under(BOARD, state)}
        scale={0.7}
        over={(at) => (
          <>
            {bump && (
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
  const yard = pictureOf(rule);
  const state = {
    at: Math.max(0, rule.at),
    gone: yard.rails.map(() => false),
    left: yard.gems,
  };
  const items = itemsOf(yard, state, rule.dir);
  return (
    <IsoPicture
      w={yard.w}
      h={yard.h}
      top={topOf(yard)}
      items={rule.at < 0 ? items.slice(0, -1) : items}
      scale={0.47}
      over={(at) =>
        rule.signs.map((sign, i) => (
          <SignMark key={i} sign={sign} at={at} size={1.25} />
        ))
      }
    />
  );
}

export default function RailsGuide({ locale }: GuideProps) {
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
        <RuleRow text={TURN_BOARD[locale]} isWide>
          <TurnSigns />
        </RuleRow>
      </ul>
    </>
  );
}
