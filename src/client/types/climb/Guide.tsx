import type { ComponentChildren } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import { type At, IsoPicture } from "../../board/IsoPicture";
import { prefersStill } from "../../help/script";
import { StepsContext } from "../../help/steps";
import { Glove } from "../../help/TraceDemo";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import {
  BOARD,
  FRAMES,
  RULES,
  type Rule,
  type Sign,
  TEXT,
  TURN,
} from "./guide-data";
import { itemsOf, topOf, under } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The Step Up guide: a small board drawn as in the game. The hand first taps a
// block that is too high, then makes a step of the crate and climbs it; then a
// picture per rule.

const LAST = FRAMES.length - 1;

/** The number of the frame to show; loops, and starts over on Replay. */
function useFrame(): number {
  const [calm] = useState(prefersStill);
  const { replay } = useContext(StepsContext);
  const [i, setI] = useState(calm ? LAST : 0);
  useEffect(() => {
    if (!calm) setI(0);
  }, [replay, calm]);
  useEffect(() => {
    if (calm) return;
    const next = i === LAST ? 0 : i + 1;
    const timer = setTimeout(() => setI(next), FRAMES[i]?.ms ?? 0);
    return () => clearTimeout(timer);
  }, [i, replay, calm]);
  return i;
}

function Demo() {
  const i = useFrame();
  const f = FRAMES[i];
  if (!f) return null;
  const { state, dir, lean } = f;
  const cell = [f.at % BOARD.w, Math.floor(f.at / BOARD.w)] as const;
  return (
    <div class="demo-stage" aria-hidden="true" inert>
      <div class="climbg">
        <IsoPicture
          w={BOARD.w}
          h={BOARD.h}
          top={topOf(BOARD)}
          items={itemsOf(BOARD, state, dir, lean ? { dir: lean, n: i } : null)}
          mark={under(BOARD, state)}
          scale={1.05}
          over={(at) => {
            // The hand is on the front of the cell, clear of what stands there.
            const p = at(cell[0] + 0.75, cell[1] + 0.8, zOf(f.at, state));
            return (
              <>
                {lean && (
                  <SignMark
                    sign={{ kind: "no", at: cell[0], z: zOf(f.at, state) }}
                    at={at}
                  />
                )}
                <g
                  class={i === 0 ? "climbg-hand is-back" : "climbg-hand"}
                  style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
                >
                  <foreignObject x={-11} y={-2} width={24} height={30}>
                    <Glove />
                  </foreignObject>
                </g>
              </>
            );
          }}
        />
        <span class={f.solved ? "demo-check is-on" : "demo-check"}>
          <span class="demo-check__badge">
            <Icon name="check" size={22} />
          </span>
        </span>
      </div>
    </div>
  );
}

const zOf = (cell: number, state: { crates: readonly { cell: number }[] }) =>
  (BOARD.ground[cell] ?? 0) +
  state.crates.filter((c) => c.cell === cell).length;

/** `size`: larger on the small pictures of the rules, to stay readable. */
function SignMark(props: { sign: Sign; at: At; size?: number }) {
  const { sign, at, size = 1 } = props;
  if (sign.kind === "go") {
    const a = at(sign.from[0], 0.5, sign.from[1]);
    const b = at(sign.to[0], 0.5, sign.to[1]);
    const turn = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    return (
      <g class="climbg-go">
        <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} />
        <path
          d="M-9 -8L0 0L-9 8"
          transform={`translate(${b.x} ${b.y}) rotate(${turn}) scale(${size})`}
        />
      </g>
    );
  }
  const p = at(sign.at + 0.5, 0.5, sign.z);
  return (
    <g
      class={`climbg-${sign.kind}`}
      transform={`translate(${p.x} ${p.y}) scale(${size})`}
    >
      <circle r={12} />
      <path
        d={
          sign.kind === "yes"
            ? "M-5 .5L-1.500 4L5.500 -4"
            : "M-4 -4L4 4M4 -4L-4 4"
        }
      />
    </g>
  );
}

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

const Row = (props: {
  text: string;
  class?: string;
  children: ComponentChildren;
}) => (
  <li class={props.class}>
    <span class="climbg-strip" aria-hidden="true">
      {props.children}
    </span>
    <span>{props.text}</span>
  </li>
);

export default function ClimbGuide({ locale }: GuideProps) {
  return (
    <>
      <div class="demo">
        <Demo />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules climbg-rules">
        {RULES.map((rule) => (
          <Row key={rule.text.en} text={rule.text[locale]}>
            <Strip rule={rule} />
          </Row>
        ))}
        <Row text={TURN[locale]} class="climbg-wide">
          <span class="climbg-turn">
            <Icon name="turnLeft" size={18} />
          </span>
          <span class="climbg-turn">
            <Icon name="turnRight" size={18} />
          </span>
        </Row>
      </ul>
    </>
  );
}
