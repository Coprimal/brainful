import type { Board, Heights } from "../../../core/types/shadow-sim.ts";
import { IsoPicture } from "../../board/IsoPicture";
import {
  Arrow,
  Hand,
  RuleRow,
  Stage,
  TurnSigns,
  useFrame,
} from "../../help/IsoDemo";
import type { GuideProps } from "../registry";
import { BOARD, FRAMES, RULES, TEXT } from "./guide-data";
import { GAP } from "./logic.ts";
import {
  itemsOf,
  Outlines,
  Plan,
  roomOf,
  topOf,
  towerAt,
  Walls,
  wallRoom,
} from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The Shadows guide: a small board drawn as in the game. The hand builds the
// tower both walls want, goes wrong once and sets it right; then a picture per
// rule.

/** A building between its walls. */
function Room(props: {
  board: Board;
  heights: Heights;
  scale: number;
  hand?: { cell: number; isBack: boolean; isHeld?: boolean };
}) {
  const { board, heights, hand } = props;
  const { n } = board;
  return (
    <IsoPicture
      w={roomOf(n)}
      h={roomOf(n)}
      top={topOf(board)}
      items={[...wallRoom(board), ...itemsOf(n, heights)]}
      scale={props.scale}
      back={(view) => <Walls board={board} heights={heights} view={view} />}
      over={(at, view) => (
        <>
          <Outlines board={board} heights={heights} view={view} />
          {hand && (
            <Hand
              p={at(
                GAP + (hand.cell % n) + 0.6,
                GAP + Math.floor(hand.cell / n) + 0.6,
                heights[hand.cell] ?? 0,
              )}
              isBack={hand.isBack}
              isHeld={hand.isHeld}
            />
          )}
        </>
      )}
    />
  );
}

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i];
  if (!f) return null;
  return (
    <Stage solved={f.solved}>
      <Room
        board={BOARD}
        heights={f.heights}
        scale={0.76}
        hand={{ cell: f.at, isBack: i === 0, isHeld: f.isHeld }}
      />
    </Stage>
  );
}

/** One tower that both walls want three of. */
const ONE: Board = { n: 1, top: 3, marked: [true], front: [3], side: [3] };

/** Towers in a row by their heights; `isStep`: an arrow over the gap. */
const Towers = (props: { row: readonly number[]; isStep?: boolean }) => (
  <IsoPicture
    w={3}
    h={1}
    top={Math.max(...props.row)}
    items={props.row.flatMap((h, i) =>
      props.isStep && h === 0 ? [] : towerAt(i, i, 0, h),
    )}
    scale={0.44}
    over={(at) =>
      props.isStep && (
        <Arrow a={at(1.25, 0.5, 0.5)} b={at(1.8, 0.5, 0.5)} size={1.1} />
      )
    }
  />
);

export default function ShadowGuide({ locale }: GuideProps) {
  return (
    <div class="shadowg">
      <div class="demo">
        <Demo />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules isog-rules">
        <RuleRow text={RULES.tower[locale]}>
          <Room board={ONE} heights={[3]} scale={0.36} />
        </RuleRow>
        <RuleRow text={RULES.tap[locale]}>
          <Towers row={[1, 0, 2]} isStep />
        </RuleRow>
        <RuleRow text={RULES.take[locale]}>
          <Towers row={[2, 0, 1]} isStep />
        </RuleRow>
        <RuleRow text={RULES.floor[locale]}>
          <Towers row={[2, 0, 1]} />
        </RuleRow>
        <RuleRow text={RULES.count[locale]}>
          <span class="shadowg-count">13 / 13</span>
        </RuleRow>
        <RuleRow text={RULES.plan[locale]}>
          <Plan w={3} h={2} cellMax={22} cubes={(x, y) => PLAN[y]?.[x] ?? 0} />
        </RuleRow>
        <RuleRow isWide text={RULES.turn[locale]}>
          <TurnSigns />
        </RuleRow>
      </ul>
    </div>
  );
}

const PLAN = [
  [2, 1, 0],
  [1, 3, 1],
];
