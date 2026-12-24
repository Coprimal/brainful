import { type Box, project, type View } from "../../../core/iso.ts";
import {
  BACK,
  type Board,
  type Go,
  LEVEL_STEPS,
  type Ray,
  type Setting,
  type Side,
  trace,
  WAY,
} from "../../../core/types/beam-sim.ts";
import { IsoPicture } from "../../board/IsoPicture";
import { Hand, RuleRow, Stage, TurnSigns, useFrame } from "../../help/IsoDemo";
import type { GuideProps } from "../registry";
import { BOARD, FRAMES, RULES, TEXT } from "./guide-data";
import { Beam, lineOf } from "./Pieces.tsx";
import { Covered, GAP, handOn, itemsOf, roomOf, topOf } from "./Shapes.tsx";
import { useSpins } from "./spin.ts";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The Light Beam guide: a small board drawn as in the game, where the hand
// turns two pillars; then a picture per rule.

/** Room for `box` in a picture; nothing is drawn there. */
const room = (id: string, box: Box) => ({ id, box });
const ROOM: Box = {
  x0: GAP,
  x1: GAP + BOARD.n,
  y0: GAP,
  y1: GAP + BOARD.n,
  z0: 0,
  z1: topOf(2),
};

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i] ?? FRAMES[0];
  const spins = useSpins(f?.setting ?? []);
  if (!f) return null;
  const { setting, at } = f;
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={roomOf(BOARD.n)}
        h={roomOf(BOARD.n)}
        top={topOf(2)}
        items={[
          ...itemsOf(BOARD, setting, { spins, levels: 2 }),
          // Above every cell, so that the picture never changes its size.
          room("room", ROOM),
        ]}
        scale={0.8}
        over={(on, view) => (
          <>
            <Covered board={BOARD} setting={setting} view={view} />
            <Hand p={on(...handOn(BOARD, at, at))} isBack={i === 0} />
          </>
        )}
      />
    </Stage>
  );
}

/** One cell with light from `side`; without pieces a crystal stands in it. */
const one = (side: Side, pieces: string, turns: number[]): Board => ({
  n: 1,
  light: { side, at: 0, z: 0 },
  pillars: pieces ? [{ x: 0, y: 0, pieces, turns, start: 0 }] : [],
  crystals: pieces ? [] : [{ x: 0, y: 0, z: 0 }],
});

/** How far the light shows outside of the cell, in cells. */
const LEAD = 0.45;

/** The light before it comes in and after it goes out, by its side. */
function endsOf(board: Board, setting: Setting, levels: number) {
  const rays = trace(board, setting).filter((r) => r.z < levels);
  const [first, last] = [rays[0], rays[rays.length - 1]];
  if (!first || !last) return [];
  const ends: { cell: Ray; side: Go }[] = [
    { cell: first, side: BACK[first.from] },
  ];
  if (last.to) ends.push({ cell: last, side: last.to });
  return ends.map(({ cell, side }) => {
    const [dx, dy, dz] = WAY[side];
    const at = (by: number) =>
      [
        GAP + cell.x + 0.5 + dx * by,
        GAP + cell.y + 0.5 + dy * by,
        (cell.z + 0.5 + dz * by) * LEVEL_STEPS,
      ] as const;
    // Seen as at the start of a game, west and north are the far sides.
    const isFar = side === "W" || side === "N";
    return { side, a: at(0.5), b: at(0.5 + LEAD), isFar };
  });
}

function Rule(props: {
  board: Board;
  setting?: Setting;
  levels?: number;
  scale?: number;
}) {
  const { board, setting = [0], levels = 1, scale = 0.8 } = props;
  const ends = endsOf(board, setting, levels);
  const lines = (view: View, isFar: boolean) =>
    ends
      .filter((e) => e.isFar === isFar)
      .map(({ side, a, b }) => (
        <Beam key={side} d={lineOf(project(view, ...a), project(view, ...b))} />
      ));
  return (
    <IsoPicture
      w={roomOf(board.n)}
      h={roomOf(board.n)}
      top={topOf(levels)}
      items={[
        ...itemsOf(board, setting, { levels, isBare: true }),
        ...ends.map(({ side, b: [x, y, z] }) =>
          room(side, { x0: x, x1: x, y0: y, y1: y, z0: z, z1: z }),
        ),
      ]}
      scale={scale}
      back={(view) => lines(view, true)}
      over={(_, view) => (
        <>
          {lines(view, false)}
          <Covered
            board={board}
            setting={setting}
            view={view}
            levels={levels}
          />
        </>
      )}
    />
  );
}

export default function BeamGuide({ locale }: GuideProps) {
  return (
    <div class="beamg">
      <div class="demo">
        <Demo />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules isog-rules">
        <RuleRow text={RULES.tube[locale]}>
          <Rule board={one("W", "t", [1])} />
        </RuleRow>
        <RuleRow text={RULES.mirror[locale]}>
          <Rule board={one("W", "T", [1])} />
        </RuleRow>
        <RuleRow text={RULES.stop[locale]}>
          <Rule board={one("S", "U", [0])} />
        </RuleRow>
        <RuleRow text={RULES.pillar[locale]}>
          <Rule board={one("W", "ut", [3, 0])} levels={2} scale={0.68} />
        </RuleRow>
        <RuleRow text={RULES.crystal[locale]}>
          <Rule board={one("W", "", [])} />
        </RuleRow>
        <RuleRow text={RULES.faint[locale]}>
          <Rule board={one("W", "u", [3])} />
        </RuleRow>
        <RuleRow isWide text={RULES.turn[locale]}>
          <TurnSigns />
        </RuleRow>
      </ul>
    </div>
  );
}
