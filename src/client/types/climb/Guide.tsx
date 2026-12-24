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
import { BOARD, FRAMES, RULES, type Rule, TEXT, TURN } from "./guide-data";
import { itemsOf, topOf, under } from "./Shapes.tsx";

export { KEYS as keys } from "./guide-data";

// The Step Up guide: a small board drawn as in the game. The hand first taps a
// block that is too high, then makes a step of the crate and climbs it; then a
// picture per rule.

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i];
  if (!f) return null;
  const { state, dir, lean } = f;
  const cell = [f.at % BOARD.w, Math.floor(f.at / BOARD.w)] as const;
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={BOARD.w}
        h={BOARD.h}
        top={topOf(BOARD)}
        items={itemsOf(BOARD, state, dir, lean ? { dir: lean, n: i } : null)}
        mark={under(BOARD, state)}
        scale={1.05}
        over={(at) => (
          <>
            {lean && (
              <SignMark
                sign={{ kind: "no", at: cell[0], z: zOf(f.at, state) }}
                at={at}
              />
            )}
            {/* On the front of the cell, clear of what stands there. */}
            <Hand
              p={at(cell[0] + 0.75, cell[1] + 0.8, zOf(f.at, state))}
              isBack={i === 0}
            />
          </>
        )}
      />
    </Stage>
  );
}

const zOf = (cell: number, state: { crates: readonly { cell: number }[] }) =>
  (BOARD.ground[cell] ?? 0) +
  state.crates.filter((c) => c.cell === cell).length;

function Strip({ rule }: { rule: Rule }) {
  const ground = [...rule.ground].map(Number);
  const board = {
    w: ground.length,
    h: 1,
    ground,
    start: rule.at,
    flag: rule.flag ?? -1,
    crates: [],
  };
  const { crate } = rule;
  const state = {
    at: rule.at,
    crates: crate === undefined ? [] : [{ cell: crate, z: ground[crate] ?? 0 }],
  };
  return (
    <IsoPicture
      w={board.w}
      h={1}
      top={topOf(board)}
      items={itemsOf(board, state, "R")}
      scale={0.47}
      over={(at) =>
        rule.signs.map((sign, i) => (
          <SignMark key={i} sign={sign} at={at} size={1.25} />
        ))
      }
    />
  );
}

export default function ClimbGuide({ locale }: GuideProps) {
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
