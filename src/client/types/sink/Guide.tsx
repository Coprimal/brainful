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

// The Soft Ground guide: a small board drawn as in the game. The hand walks
// down over the soft cell, taps a firm one that is too high, and comes back up
// on the one that sank; then a picture per rule.

/** The picture keeps its size from the first step to the last. */
const FIT = FRAMES.flatMap(({ state, dir }) =>
  itemsOf(BOARD, state, dir).map(({ box }) => box),
);

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i];
  if (!f) return null;
  const { state, dir, lean } = f;
  const [x, y] = [f.at % BOARD.w, Math.floor(f.at / BOARD.w)];
  const z = state.high[f.at] ?? 0;
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={BOARD.w}
        h={BOARD.h}
        top={topOf(BOARD)}
        items={itemsOf(BOARD, state, dir, lean ? { dir: lean, n: i } : null)}
        mark={under(state)}
        scale={0.7}
        fit={FIT}
        over={(at) => (
          <>
            {lean && (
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
  const { room, state } = pictureOf(rule);
  return (
    <IsoPicture
      w={room.w}
      h={1}
      top={topOf(room)}
      items={itemsOf(room, state, "R")}
      scale={0.47}
      over={(at) =>
        rule.signs.map((sign, i) => (
          <SignMark key={i} sign={sign} at={at} size={1.25} />
        ))
      }
    />
  );
}

export default function SinkGuide({ locale }: GuideProps) {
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
        <RuleRow text={TURN_BOARD[locale]} isWide={RULES.length % 2 === 0}>
          <TurnSigns />
        </RuleRow>
      </ul>
    </>
  );
}
