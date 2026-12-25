import { heightOf } from "../../../core/types/wind-sim.ts";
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
import { itemsOf, topOf, under, Ways } from "./Shapes.tsx";

export { KEYS as keys } from "./guide-data";

// The Glide guide: a small board drawn as in the game. The hand first taps a
// block that is too high, then takes the gem and lets the fan lift the walker;
// then a picture per rule.

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i];
  if (!f) return null;
  const { state, dir, stuck, from, moves, solved } = f;
  const [x, y] = [f.at % BOARD.w, Math.floor(f.at / BOARD.w)];
  const z = BOARD.ground[f.at] ?? 0;
  return (
    <Stage solved={solved}>
      <IsoPicture
        w={BOARD.w}
        h={BOARD.h}
        top={topOf(BOARD)}
        items={itemsOf(BOARD, state, {
          dir,
          bump: stuck ? { dir: stuck, n: i } : null,
          came: from === undefined ? null : { from, dir, gem: false },
        })}
        mark={under(state)}
        scale={0.7}
        over={(at, view) => (
          <>
            {!solved && (
              <Ways
                key={moves}
                cliff={BOARD}
                at={state.at}
                view={view}
                wait={from === undefined ? 0 : 300}
              />
            )}
            {stuck && (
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
  const { cliff, state } = pictureOf(rule);
  return (
    <IsoPicture
      w={cliff.w}
      h={cliff.h}
      top={Math.max(topOf(cliff), heightOf(cliff, state.at) + 1.45)}
      items={itemsOf(cliff, state, { dir: "R" })}
      scale={cliff.w > 3 ? 0.38 : 0.44}
      over={(at, view) => (
        <>
          {rule.hasWays && <Ways cliff={cliff} at={state.at} view={view} />}
          {rule.signs.map((sign, i) => (
            <SignMark key={i} sign={sign} at={at} size={1.25} />
          ))}
        </>
      )}
    />
  );
}

export default function WindGuide({ locale }: GuideProps) {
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
        <RuleRow
          text={TURN_BOARD[locale]}
          isWide={(RULES.length as number) % 2 === 0}
        >
          <TurnSigns />
        </RuleRow>
      </ul>
    </>
  );
}
