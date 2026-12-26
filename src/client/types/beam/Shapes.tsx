import type { ComponentChildren } from "preact";
import {
  BASE,
  type Box,
  cellBox,
  project,
  type View,
} from "../../../core/iso.ts";
import {
  type Board,
  type Cell,
  LEVEL_STEPS as LEVEL,
  LEVELS,
  litOf,
  type Piece,
  type Ray,
  type Setting,
  trace,
  WAY,
} from "../../../core/types/beam-sim.ts";
import { type At, type IsoItem, roundness } from "../../board/IsoPicture";
import { Beam, Crystal, Light, lineOf, Part, wayAt } from "./Pieces.tsx";
import "./shapes.css";

// The Light Beam board as the boxes and lines of a 3D picture: pillars,
// crystals, the lamp, and the light cut at the borders of the cells.

/** The room round the floor, in cells: the lamp stands outside of it. */
export const GAP = 0.3;

export const roomOf = (n: number) => n + 2 * GAP;
export const topOf = (levels = LEVELS) => levels * LEVEL;

const keyOf = ({ x, y, z }: Cell) => `${x},${y},${z}`;

/** The light in every cell it goes through. */
function lightIn(rays: readonly Ray[]): Map<string, Ray[]> {
  const out = new Map<string, Ray[]>();
  for (const r of rays) out.set(keyOf(r), [...(out.get(keyOf(r)) ?? []), r]);
  return out;
}

const pieceAt = (board: Board, pillar: number, z: number) =>
  (board.pillars[pillar]?.pieces[z] ?? ".") as Piece;

/** The part of a cell that is tapped as its pillar: about the piece in it. */
const TAP = 0.08;

const boxAt = ({ x, y, z }: Cell, inset = 0): Box =>
  cellBox(GAP + x, GAP + y, z * LEVEL, (z + 1) * LEVEL, inset);

/** The id of what is tapped as pillar `i`; `floorOf`: the tile under it. */
const tapId = (i: number, z: number) => `pillar${i},${z}`;
export const pillarOf = (id: string): number =>
  /^pillar\d/.test(id) ? Number.parseInt(id.slice(6), 10) : -1;
export const floorOf = (i: number) => tapId(i, -1);

function lampOf(board: Board): IsoItem {
  const { n, light } = board;
  const { side, at, z } = light;
  const [dx, dy] = WAY[side];
  const along = (d: number) => (d === 0 ? at : d < 0 ? 0 : n - 1);
  const cell = { x: along(dx), y: along(dy), z };
  // Half its size, long the way it shines.
  const [w, h] = dx ? [0.215, 0.24] : [0.24, 0.215];
  const mid = {
    x: GAP + cell.x + 0.5 + dx * 0.835,
    y: GAP + cell.y + 0.5 + dy * 0.835,
  };
  const box = {
    x0: mid.x - w,
    x1: mid.x + w,
    y0: mid.y - h,
    y1: mid.y + h,
    z0: z * LEVEL + 0.25,
    z1: z * LEVEL + 0.95,
  };
  return {
    id: "lamp",
    box,
    color: "var(--beam-lamp)",
    ghost: true,
    deco: (at) => {
      // From the lamp's front to the edge of the floor.
      const front = { x: w - dx * w, y: h - dy * h };
      const by = 0.12;
      return (
        <Beam
          d={lineOf(
            at(front.x, front.y, LEVEL / 2 - 0.25),
            at(front.x - dx * by, front.y - dy * by, LEVEL / 2 - 0.25),
          )}
        />
      );
    },
  };
}

type Options = {
  /** How far each pillar still has to turn, in degrees. */
  spins?: readonly number[];
  /** Only so many levels, for the guide's small pictures. */
  levels?: number;
  isBare?: boolean;
  /** The way of the light does not show, only which crystals it lights. */
  isDark?: boolean;
};

/** Everything on the board, with the light of `setting`. */
export function itemsOf(
  board: Board,
  setting: Setting,
  { spins = [], levels = LEVELS, isBare, isDark }: Options = {},
): IsoItem[] {
  const { n } = board;
  const rays = trace(board, setting);
  const shown = isDark ? [] : rays;
  const light = lightIn(shown);
  const lit = litOf(board, rays);
  const items: IsoItem[] = isBare ? [] : [lampOf(board)];
  for (let i = 0; i < n * n; i++) {
    const [x, y] = [i % n, Math.floor(i / n)];
    const pillar = board.pillars.findIndex((p) => p.x === x && p.y === y);
    const isLit = shown.some((r) => r.x === x && r.y === y);
    items.push({
      id: pillar < 0 ? `floor${i}` : floorOf(pillar),
      box: cellBox(GAP + x, GAP + y, -BASE, 0),
      color: "var(--board-cell)",
      top: pillar < 0 ? undefined : "var(--beam-base)",
      deco: isLit ? (at) => <Spot at={at} /> : undefined,
    });
    for (let z = 0; z < levels; z++) {
      const cell = { x, y, z };
      const ways = light.get(keyOf(cell)) ?? [];
      const crystal = board.crystals.findIndex(
        (c) => c.x === x && c.y === y && c.z === z,
      );
      let deco: ((at: At) => ComponentChildren) | undefined;
      if (pillar >= 0) {
        const piece = pieceAt(board, pillar, z);
        const p = board.pillars[pillar];
        const isTop = !p || /^\.*$/.test(p.pieces.slice(z + 1));
        if (piece !== "." || !isTop) {
          deco = (at) => (
            <Part
              piece={piece}
              dir={(setting[pillar] ?? 0) + (p?.turns[z] ?? 0)}
              ways={ways}
              spin={spins[pillar]}
              isTop={isTop}
              at={at}
            />
          );
          items.push({ id: tapId(pillar, z), box: boxAt(cell, TAP) });
        }
      } else if (crystal >= 0)
        deco = (at) => (
          <>
            <path
              class="beam__stand"
              d={lineOf(at(0.5, 0.5, -z * LEVEL), at(0.5, 0.5, 0.25))}
            />
            <Light piece="." ways={ways} at={at} />
            <Crystal at={at} isLit={lit[crystal] ?? false} />
          </>
        );
      if (!deco && ways.length > 0)
        deco = (at) => <Light piece="." ways={ways} at={at} />;
      if (deco)
        items.push({ id: keyOf(cell), box: boxAt(cell), ghost: true, deco });
    }
  }
  return items;
}

/** A soft spot on the floor: over which cells the light goes. */
function Spot({ at }: { at: At }) {
  const c = at(0.5, 0.5, BASE);
  return (
    <ellipse
      class="beam__spot"
      cx={c.x.toFixed(1)}
      cy={c.y.toFixed(1)}
      rx={13}
      ry={13 * roundness(at)}
    />
  );
}

/** The whole way of the light, faint, over whatever covers it. */
export function Covered(props: {
  board: Board;
  setting: Setting;
  view: View;
  levels?: number;
}) {
  const { board, setting, view, levels = LEVELS } = props;
  const d = trace(board, setting)
    .filter((r) => r.z < levels)
    .map((r) => {
      const at: At = (x, y, z) =>
        project(view, GAP + r.x + x, GAP + r.y + y, r.z * LEVEL + z);
      return wayAt(at, r, pieceAt(board, r.pillar, r.z));
    })
    .join("");
  return <path class="beam__xray" d={d} />;
}

/** Where a hand taps pillar `i`: on its piece on level `z`. */
export function handOn(board: Board, i: number, z: number) {
  const p = board.pillars[i];
  return [
    GAP + (p?.x ?? 0) + 0.6,
    GAP + (p?.y ?? 0) + 0.6,
    (z + 0.5) * LEVEL,
  ] as const;
}
