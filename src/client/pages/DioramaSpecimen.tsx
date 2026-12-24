import { BASE, cellBox, type Point } from "../../core/iso.ts";
import { type At, type IsoItem, ink, roundness } from "../board/IsoPicture";
import { blockOn, flagOn, gemOn, walkerOn } from "../board/RoomPieces";
import { facesOf, line, One, type Scene, xy } from "./ForcesSpecimen";
import "./diorama-specimen.css";

// Look gate of three planned types in which the building itself is the toy, for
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

// ---- blocks on rails ----------------------------------------------------

const RAIL = "color-mix(in oklab, var(--board-key-3) 66%, var(--board-cell))";
const IN = 0.1;
const WIDE = 1 - 2 * IN;

/** An arrow on each side it can lie on, the way the block goes. */
function goes(at: At, [dx, dy, dz]: Vec) {
  const o = at(0, 0, 0);
  const faces = [
    { mid: [at(1, 0, 0).y > o.y ? WIDE : 0, 0.5 * WIDE, 0.5], normal: 0 },
    { mid: [0.5 * WIDE, at(0, 1, 0).y > o.y ? WIDE : 0, 0.5], normal: 1 },
    { mid: [0.5 * WIDE, 0.5 * WIDE, 1], normal: 2 },
  ] as const;
  const way = [dx, dy, dz] as const;
  const along = way.findIndex((v) => v !== 0);
  return faces
    .filter((f) => f.normal !== along)
    .map(({ mid, normal }) => {
      const side = 3 - along - normal;
      const p = (a: number, b: number) => {
        const v = mid.map((m, i) => {
          if (i === along) return m + a * (way[i] as number);
          return i === side ? m + b : m;
        }) as [number, number, number];
        return at(...v);
      };
      return shape([
        p(-0.28, -0.06),
        p(0.02, -0.06),
        p(0.02, -0.19),
        p(0.29, 0),
        p(0.02, 0.19),
        p(0.02, 0.06),
        p(-0.28, 0.06),
      ]);
    });
}

const slider = (id: string, [x, y, z]: Vec, way: Vec): IsoItem => ({
  id,
  box: cellBox(x, y, z, z + 1, IN),
  color: RAIL,
  deco: (at) =>
    goes(at, way).map((d, i) => <path key={i} class="diorama-go" d={d} />),
});

/** Where the block stands after its next move: only its edges. */
const place = (id: string, [x, y, z]: Vec): IsoItem => ({
  id: `place ${id}`,
  // Flat, so that somebody can stand in it.
  box: cellBox(x, y, z, z + 0.01, IN),
  deco: (at) =>
    facesOf(at, WIDE, 1).map((on, i) => (
      <path
        key={i}
        class="diorama-place"
        d={shape([on(0, 0), on(1, 0), on(1, 1), on(0, 1)])}
      />
    )),
});

/** A groove in the floor from one cell to another in its column. */
const groove = (x: number, y0: number, y1: number): IsoItem => ({
  id: "groove",
  box: { x0: x, x1: x + 1, y0, y1: y1 + 1, z0: 0, z1: 0 },
  deco: (at) => {
    const long = y1 + 1 - y0;
    const band = (half: number, from: number, to: number) =>
      shape([
        at(0.5 - half, from, 0),
        at(0.5 + half, from, 0),
        at(0.5 + half, to, 0),
        at(0.5 - half, to, 0),
      ]);
    return (
      <>
        <path class="diorama-groove" d={band(0.09, 0.12, long - 0.12)} />
        <path class="diorama-stop" d={band(0.24, 0.06, 0.15)} />
        <path class="diorama-stop" d={band(0.24, long - 0.15, long - 0.06)} />
      </>
    );
  },
});

const METAL = "color-mix(in oklab, var(--board-ink) 48%, var(--board-cell))";
const bar = (id: string, box: IsoItem["box"], color = METAL): IsoItem => ({
  id,
  box,
  color,
});

/** Two thin posts at corners of the cell, with a cap where the block stops. */
const posts = (x: number, y: number, high: number): IsoItem[] =>
  [
    [1, 0],
    [0, 1],
  ].flatMap(([i, j]) => {
    const [x0, y0] = [x + (i ? 0.91 : 0.01), y + (j ? 0.91 : 0.01)];
    const at = { x0, x1: x0 + 0.08, y0, y1: y0 + 0.08 };
    return [
      bar(`post ${i}`, { ...at, z0: 0, z1: high }),
      bar(
        `cap ${i}`,
        {
          x0: x0 - 0.05,
          x1: x0 + 0.13,
          y0: y0 - 0.05,
          y1: y0 + 0.13,
          z0: high,
          z1: high + 0.1,
        },
        ink(METAL, 30),
      ),
    ];
  });

/** A bar in the air from (x, y) to the next cell, on a post at each end. */
const beam = (x: number, y: number, z: number): IsoItem[] => {
  const mid = { y0: y + 0.44, y1: y + 0.56 };
  const top = z - 0.02;
  return [
    ...[x + 0.3, x + 1.6].map((x0) =>
      bar(`leg ${x0}`, { ...mid, x0, x1: x0 + 0.1, z0: 0, z1: top - 0.14 }),
    ),
    bar("beam", { ...mid, x0: x + 0.1, x1: x + 1.9, z0: top - 0.14, z1: top }),
    ...[x + 0.02, x + 1.9].map((x0) =>
      bar(
        `end ${x0}`,
        {
          x0,
          x1: x0 + 0.08,
          y0: y + 0.34,
          y1: y + 0.66,
          z0: top - 0.24,
          z1: top,
        },
        ink(METAL, 30),
      ),
    ),
  ];
};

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

const FLOOR = [
  ...ground(["2000", "0000", "0000", "0000"]),
  groove(1, 0, 2),
  flagOn([0, 0, 2]),
];
const [BACK, FRONT] = [
  [0, -1, 0],
  [0, 1, 0],
] as const;

const HIGH = [
  ...ground(["0000", "2002", "2000", "0000"]),
  ...posts(0, 3, 2),
  ...beam(1, 1, 1),
  flagOn([3, 1, 2]),
];
const [UP, DOWN, EAST, WEST] = [
  [0, 0, 1],
  [0, 0, -1],
  [1, 0, 0],
  [-1, 0, 0],
] as const;
const LOW = [slider("a", [0, 3, 0], UP), place("a", [0, 3, 1])];
const RAISED = [slider("a", [0, 3, 1], DOWN), place("a", [0, 3, 0])];
const NEAR = [slider("b", [1, 1, 1], EAST), place("b", [2, 1, 1])];
const FAR = [slider("b", [2, 1, 1], WEST), place("b", [1, 1, 1])];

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
    top: 3.5,
    frames: [
      {
        items: [
          ...FLOOR,
          slider("a", [1, 2, 0], BACK),
          place("a", [1, 0, 0]),
          walkerOn([3, 3, 0], { dir: "U" }),
        ],
      },
      {
        items: [
          ...FLOOR,
          slider("a", [1, 2, 0], BACK),
          place("a", [1, 0, 0]),
          walkerOn([1, 2, 1], { dir: "L" }),
        ],
      },
      {
        items: [
          ...FLOOR,
          slider("a", [1, 0, 0], FRONT),
          place("a", [1, 2, 0]),
          walkerOn([1, 0, 1], { dir: "L" }),
        ],
      },
      {
        items: [
          ...FLOOR,
          slider("a", [1, 0, 0], FRONT),
          place("a", [1, 2, 0]),
          walkerOn([0, 0, 2], { dir: "L" }),
        ],
      },
    ],
  },
  {
    w: 4,
    h: 4,
    top: 3.5,
    frames: [
      {
        items: [...HIGH, ...LOW, ...NEAR, walkerOn([0, 3, 1], { dir: "U" })],
      },
      {
        items: [...HIGH, ...RAISED, ...NEAR, walkerOn([0, 3, 2], { dir: "U" })],
      },
      {
        items: [...HIGH, ...RAISED, ...NEAR, walkerOn([1, 1, 2], { dir: "R" })],
      },
      {
        items: [...HIGH, ...RAISED, ...FAR, walkerOn([2, 1, 2], { dir: "R" })],
      },
      {
        items: [...HIGH, ...RAISED, ...FAR, walkerOn([3, 1, 2], { dir: "R" })],
      },
    ],
  },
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
