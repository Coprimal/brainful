import { useState } from "preact/hooks";
import { BASE, cellBox, type Dir, type Point, UNIT } from "../../core/iso.ts";
import {
  beside,
  canWalk,
  DIRS,
  type Move,
  moveOf,
  parseRoom,
  type Room,
  type RoomGame,
  WELL,
} from "../../core/room.ts";
import { type At, type IsoItem, ink, roundness } from "../board/IsoPicture";
import { RoomBoard } from "../board/RoomBoard";
import { blockOn, flagOn, gemOn, walkerOn } from "../board/RoomPieces";
import type { ViewProps } from "../types/registry";
import { Icon } from "../ui/Icon";
import { facesOf, line, One, type Scene, xy } from "./ForcesSpecimen";
import "./diorama-specimen.css";

// Look gate of four planned types in which the building itself is the toy, for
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

// ---- a cross that turns -------------------------------------------------

const TABLE = "color-mix(in oklab, var(--board-key-4) 62%, var(--board-cell))";
/** The middle of the cross, and the room round its arms. */
const PIVOT = { x: 1.5, y: 2.5 };
const GAP = 0.08;

const turn = (quarters: number) => ({ id: "table", ...PIVOT, quarters });

/** The dark square under the cross. */
const well: IsoItem = {
  id: "well",
  box: { x0: 0, x1: 3, y0: 1, y1: 4, z0: -BASE, z1: -BASE },
  deco: (at) => (
    <path
      class="diorama-well"
      d={shape([at(0, 0, 0), at(3, 0, 0), at(3, 3, 0), at(0, 3, 0)])}
    />
  ),
};

/** Four arrows on the rim, one in each corner of the cross. */
const plate = (quarters: number): IsoItem => ({
  id: "plate",
  box: { x0: 0, x1: 3, y0: 1, y1: 4, z0: -BASE, z1: -BASE },
  turn: turn(quarters),
  deco: (at) => {
    const mid = at(1.5, 1.5, 0);
    const r = 1.46 * UNIT;
    const p = (deg: number, far: number) => {
      const t = (deg * Math.PI) / 180;
      return at(1.5 + Math.cos(t) * far, 1.5 + Math.sin(t) * far, 0);
    };
    const arrow = (corner: number) => {
      const [from, neck, tip] = [corner - 27, corner + 5, corner + 27];
      const rim = Array.from(
        { length: 9 },
        (_, i) => from + ((neck - from) * i) / 8,
      );
      return shape([
        ...rim.map((deg) => p(deg, 1.29)),
        p(neck, 1.43),
        p(tip, 1.2),
        p(neck, 0.97),
        ...rim.reverse().map((deg) => p(deg, 1.11)),
      ]);
    };
    return (
      <>
        <ellipse
          class="diorama-disc"
          cx={mid.x}
          cy={mid.y}
          rx={r}
          ry={r * roundness(at)}
        />
        <path
          class="diorama-turn"
          d={[45, 135, 225, 315].map(arrow).join("")}
        />
      </>
    );
  },
});

/**
 * How deep the button on the middle is pushed in (0 to 1): down as a quarter
 * turn starts, up again as it ends. An undo turns back without it.
 */
function pressed(by: number) {
  if (by >= 0) return 0;
  const gone = 1 - (-by % 90 || 90) / 90;
  return Math.min(1, gone / 0.25, (1 - gone) / 0.4);
}

const hub = (quarters: number): IsoItem => ({
  id: "hub",
  box: cellBox(1, 2, -BASE, 0, GAP),
  turn: turn(quarters),
  color: TABLE,
  deco: (at, by) => {
    const mid = 0.5 - GAP;
    const foot = at(mid, mid, BASE);
    const top = at(mid, mid, BASE + 0.2 * (1 - 0.85 * pressed(by)));
    const flat = roundness(at);
    const [r, ry] = [9, 9 * flat];
    return (
      <>
        <ellipse
          class="diorama-socket"
          cx={foot.x}
          cy={foot.y}
          rx={r + 3}
          ry={ry + 3 * flat}
        />
        <path
          class="diorama-pin"
          d={`M${foot.x - r} ${top.y}V${foot.y}a${r} ${ry} 0 0 0 ${2 * r} 0V${top.y}z`}
        />
        <ellipse
          class="diorama-pin is-top"
          cx={top.x}
          cy={top.y}
          rx={r}
          ry={ry}
        />
      </>
    );
  },
});

/** An arm on the cell beside the middle: 0 to the right, then clockwise. */
function arm(side: number, high: number, quarters: number): IsoItem {
  const [dx, dy] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ][side % 4] as [number, number];
  const box = cellBox(1 + dx, 2 + dy, -BASE, high, GAP);
  // As far as the middle, which is smaller than its cell too.
  if (dx > 0) box.x0 -= 2 * GAP;
  if (dx < 0) box.x1 += 2 * GAP;
  if (dy > 0) box.y0 -= 2 * GAP;
  if (dy < 0) box.y1 += 2 * GAP;
  return {
    id: `arm ${1 + dx} ${2 + dy}`,
    box,
    turn: turn(quarters),
    color: TABLE,
  };
}

/** The cross of the first board, with arms to the back and to the left. */
const cross = (quarters: number) => [
  plate(quarters),
  hub(quarters),
  arm(3 + quarters, 1, quarters),
  arm(2 + quarters, 1, quarters),
];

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

const TURN = [
  ...ground(["1113", "...1", "...1", "...1"]),
  well,
  flagOn([3, 3, 1]),
];
/** The walker on the cross. */
const rider = (at: Vec, dir: "D" | "L", quarters: number): IsoItem => ({
  ...walkerOn(at, { dir }),
  turn: turn(quarters),
});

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
    top: 4,
    frames: [
      { items: [...TURN, ...cross(0), walkerOn([2, 0, 1], { dir: "L" })] },
      { items: [...TURN, ...cross(0), rider([1, 1, 1], "D", 0)] },
      { items: [...TURN, ...cross(1), rider([2, 2, 1], "L", 1)] },
      { items: [...TURN, ...cross(1), walkerOn([3, 3, 1], { dir: "D" })] },
    ],
  },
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

// ---- one room to play in ------------------------------------------------

// The first board on RoomBoard, to try out the parts that turn before the
// first type is built on them; `1` or a tap on the cross turns it.

const HALL = parseRoom(
  {
    ground: ["1113", "...1", "...1", "...1"],
    items: ["..S.", "....", "....", "...F"],
  },
  {},
  true,
) as Room;
const HUB = 9;
/** The cells of the arms, to the right of the middle and then clockwise. */
const ARMS = [10, 13, 8, 5];
/** Which of them there are at the start. */
const HAS_ARM = [2, 3];

type Hall = { at: number; quarters: number };

const heightIn = (s: Hall, cell: number) => {
  if (cell === HUB) return 0;
  const side = ARMS.indexOf(cell);
  if (side < 0) return HALL.ground[cell] ?? WELL;
  return HAS_ARM.includes((side + 3 * s.quarters) % 4) ? 1 : WELL;
};

const hall: RoomGame<Hall> = {
  start: { at: HALL.start, quarters: 0 },
  key: (s) => `${s.at} ${s.quarters % 4}`,
  moves: (s) => {
    const all: Move<Hall>[] = DIRS.flatMap((letter) => {
      const to = beside(HALL, s.at, letter);
      return to >= 0 && canWalk(heightIn(s, s.at), heightIn(s, to))
        ? [{ letter, state: { ...s, at: to }, isUse: false }]
        : [];
    });
    const side = ARMS.indexOf(s.at);
    const at = side < 0 ? s.at : (ARMS[(side + 1) % 4] as number);
    all.push({
      letter: "1",
      state: { at, quarters: s.quarters + 1 },
      isUse: true,
    });
    return all;
  },
  isWon: (s) => s.at === HALL.flag,
};

const NEXT = { U: "R", R: "D", D: "L", L: "U" } as const;

/** The way the walker looks: it goes round with what it stands on. */
function lookOf(moves: string) {
  let dir: Dir = "L";
  let state = hall.start;
  for (const letter of moves) {
    const isOn = state.at === HUB || ARMS.includes(state.at);
    if (letter !== "1") dir = letter as Dir;
    else if (isOn) dir = NEXT[dir];
    state = moveOf(hall, state, letter)?.state ?? state;
  }
  return dir;
}

function Try() {
  const [keys, setKeys] = useState({ undo: 0, reset: 0, hint: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const press = (key: keyof typeof keys) => () =>
    setKeys((k) => ({ ...k, [key]: k[key] + 1 }));
  const spot = (cell: number) => [cell % 4, Math.floor(cell / 4)] as const;
  const isPart = (id: string) => /^(arm|hub|plate)/.test(id);
  return (
    <div class="forces__one">
      <h4>{SCENES.length + 1}</h4>
      <RoomBoard
        play={
          {
            mode: "play",
            submission: null,
            revealed: false,
            onSubmit: () => ({ ok: true }),
            onCanUndo: setCanUndo,
            resetKey: keys.reset,
            undoKey: keys.undo,
            hintKey: keys.hint,
          } as unknown as ViewProps
        }
        game={hall}
        w={4}
        h={4}
        top={4}
        name={`${SCENES.length + 1}`}
        say={(look) => look.moves.slice(-1)}
        cellOf={(_, id) =>
          HALL.ground.findIndex((_, i) => id === `cell ${spot(i).join(" ")}`)
        }
        under={(s) => {
          if (s.at === HUB) return "hub";
          const kind = ARMS.includes(s.at) ? "arm" : "cell";
          return `${kind} ${spot(s.at).join(" ")}`;
        }}
        letterOfTap={(_, id) => (isPart(id) ? "1" : undefined)}
        letterOfKey={(_, e) => (e.key === "1" ? "1" : undefined)}
        items={({ state, moves, bump }) => {
          const isOn = state.at === HUB || ARMS.includes(state.at);
          const lean = DIRS.find((d) => d === bump?.letter);
          return [
            ...TURN,
            ...cross(state.quarters),
            {
              ...walkerOn([...spot(state.at), heightIn(state, state.at)], {
                dir: lean ?? lookOf(moves),
                bump: bump && lean ? { dir: lean, n: bump.n } : null,
              }),
              turn: isOn ? turn(state.quarters) : undefined,
            },
          ];
        }}
      >
        <div class="forces__frames">
          <button
            type="button"
            disabled={!canUndo}
            aria-label="Undo"
            onClick={press("undo")}
          >
            <Icon name="undo" />
          </button>
          <button type="button" aria-label="Reset" onClick={press("reset")}>
            <Icon name="reset" />
          </button>
          <button type="button" aria-label="Hint" onClick={press("hint")}>
            <Icon name="bulb" />
          </button>
        </div>
      </RoomBoard>
    </div>
  );
}

export const DioramaSpecimen = () => (
  <div class="forces">
    {SCENES.map((scene, i) => (
      <One key={i} scene={scene} n={i + 1} />
    ))}
    <Try />
  </div>
);
