import { BASE, cellBox, type Point } from "../../core/iso.ts";
import { facesOf, line, xy } from "../board/faces.ts";
import { type IsoItem, roundness } from "../board/IsoPicture";
import { blockOn, flagOn, gemOn, walkerOn } from "../board/RoomPieces";
import { One, type Scene } from "./ForcesSpecimen";
import "./diorama-specimen.css";

// Look gate of two planned types in which the building itself is the toy, for
// now on the styleguide only: each board step by step. Nothing here is a game.

type Vec = readonly [x: number, y: number, z: number];

/** `.`: no block there. */
const ground = (rows: readonly string[]): IsoItem[] =>
  rows.flatMap((row, y) =>
    [...row].flatMap((h, x) =>
      h === "." ? [] : [blockOn(`cell ${x} ${y}`, [x, y, Number(h)])],
    ),
  );

const shape = (points: readonly Point[]) => `${line(points)}Z`;

// ---- ground that gives way ----------------------------------------------

const SOFT = "color-mix(in oklab, var(--board-key-2) 46%, var(--board-cell))";

/** Where the buttons sit: as many as the steps it can still sink. */
const BUTTONS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[0.5, 0.5]],
  [
    [0.33, 0.33],
    [0.67, 0.67],
  ],
  [
    [0.28, 0.28],
    [0.5, 0.5],
    [0.72, 0.72],
  ],
];

/** A cushion for every step it is high; worn down it is a flat cloth. */
const soft = (x: number, y: number, high: number): IsoItem => ({
  id: `soft ${x} ${y}`,
  box: cellBox(x, y, -BASE, high),
  grows: true,
  color: SOFT,
  deco: (at) => {
    const [a, b] = [0.13, 0.87];
    const flat = roundness(at);
    // From the top down: that is where a floor that sinks is.
    const sides = facesOf((x, y, z) => at(x, y, z - high), 1, high);
    return (
      <>
        {sides.slice(0, 2).map((on, i) =>
          Array.from({ length: high }, (_, step) => {
            const [from, to] = [on(0, step / high), on(1, step / high)];
            const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + 5 };
            return (
              <path
                key={`${i} ${step}`}
                class="diorama-fold"
                d={`M${xy(from)}Q${xy(mid)} ${xy(to)}`}
              />
            );
          }),
        )}
        <path
          class={high ? "diorama-seam" : "diorama-seam is-worn"}
          d={shape([at(a, a, 0), at(b, a, 0), at(b, b, 0), at(a, b, 0)])}
        />
        {BUTTONS[high]?.map(([u, v]) => {
          const p = at(u, v, 0);
          return (
            <ellipse
              key={u}
              class="diorama-button"
              cx={p.x}
              cy={p.y}
              rx={6.5}
              ry={6.5 * flat}
            />
          );
        })}
      </>
    );
  },
});

// ---- the boards ---------------------------------------------------------

const as = (id: string, item: IsoItem): IsoItem => ({ ...item, id });

const PAIR = [
  ...ground(["3322", "3300", "0000", "0000"]),
  as("flag 1", flagOn([3, 0, 2])),
  as("flag 2", flagOn([3, 1, 0])),
];
const two = (a: Vec, b: Vec, dir: "U" | "R") => [
  as("walker 1", walkerOn(a, { dir })),
  as("walker 2", walkerOn(b, { dir })),
];

const worn = (high: number) => [
  ...ground(["0322", "002.", "0000", "0000"]),
  soft(3, 1, high),
  flagOn([2, 1, 2]),
];

const SCENES: Scene[] = [
  {
    w: 4,
    h: 4,
    top: 4,
    frames: [
      { items: [...PAIR, ...two([2, 1, 0], [2, 2, 0], "U")] },
      { items: [...PAIR, ...two([2, 1, 0], [2, 1, 1], "U")] },
      { items: [...PAIR, ...two([2, 1, 0], [2, 0, 2], "U")] },
      { items: [...PAIR, ...two([3, 1, 0], [3, 0, 2], "R")] },
    ],
  },
  {
    w: 4,
    h: 4,
    top: 4,
    frames: [
      {
        items: [
          ...worn(2),
          gemOn("gem", [3, 2, 0]),
          walkerOn([3, 0, 2], { dir: "D" }),
        ],
      },
      {
        items: [
          ...worn(2),
          gemOn("gem", [3, 2, 0]),
          walkerOn([3, 1, 2], { dir: "D" }),
        ],
      },
      { items: [...worn(1), walkerOn([3, 2, 0], { dir: "U" })] },
      { items: [...worn(1), walkerOn([3, 1, 1], { dir: "L" })] },
      { items: [...worn(0), walkerOn([2, 1, 2], { dir: "L" })] },
    ],
  },
];

export const DioramaSpecimen = () => (
  <div class="forces">
    {SCENES.map((scene, i) => (
      <One key={i} scene={scene} n={i + 1} />
    ))}
  </div>
);
