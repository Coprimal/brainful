import { useState } from "preact/hooks";
import { cellBox, UNIT } from "../../core/iso.ts";
import {
  beside,
  canWalk,
  DIRS,
  type Move,
  parseRoom,
  type Room,
  type RoomGame,
  topOf,
} from "../../core/room.ts";
import { line, type OnFace, upright } from "../board/faces.ts";
import { IsoBoard } from "../board/IsoBoard";
import { type IsoItem, roundness } from "../board/IsoPicture";
import type { Spot } from "../board/isoTurn";
import { RoomBoard } from "../board/RoomBoard";
import { blockOn, crateOn, flagOn, walkerOn } from "../board/RoomPieces";
import type { ViewProps } from "../types/registry";
import { Icon } from "../ui/Icon";
import "./forces-specimen.css";

// Look gate of a planned type, for now on the styleguide only: it shows
// the force just before and just after it acts. Nothing here is a game.

// ---- pieces -------------------------------------------------------------

const ground = (rows: readonly string[]): IsoItem[] =>
  rows.flatMap((row, y) =>
    [...row].map((h, x) => blockOn(`cell ${x} ${y}`, [x, y, Number(h)])),
  );

const LIFT = "var(--board-key-4)";
const diamond = (on: OnFace, r: number) =>
  `${line([on(0.5 - r, 0.5), on(0.5, 0.5 - r), on(0.5 + r, 0.5), on(0.5, 0.5 + r)])}Z`;

/** A round button; it goes down under a weight. */
const plate = (x: number, y: number, z: number, isDown: boolean): IsoItem => ({
  id: "plate",
  box: cellBox(x, y, z, z + 0.08, 0.04),
  color: "color-mix(in oklab, var(--board-ink) 22%, var(--board-cell))",
  deco: (at) => {
    const high = isDown ? 0.1 : 0.26;
    const on = (h: number): OnFace =>
      upright((u, v) => at(u * 0.92, v * 0.92, h));
    const [low, top] = [at(0.46, 0.46, 0.08), at(0.46, 0.46, high)];
    const r = 0.36 * UNIT;
    const flat = r * roundness(at);
    return (
      <>
        <path
          class="forces-button is-side"
          d={`M${top.x - r} ${top.y}L${low.x - r} ${low.y}A${r} ${flat} 0 0 0 ${low.x + r} ${low.y}L${top.x + r} ${top.y}Z`}
        />
        <ellipse class="forces-button" cx={top.x} cy={top.y} rx={r} ry={flat} />
        <path class="forces-diamond" d={diamond(on(high), 0.24)} />
      </>
    );
  },
});

/** A platform; `up`: how many steps it stands over its floor. */
const lift = (x: number, y: number, z: number, up: number): IsoItem[] => {
  const slab: IsoItem = {
    id: "lift",
    box: cellBox(x, y, z + Math.max(0, up - 0.2), z + Math.max(0.2, up), 0.02),
    color: LIFT,
    deco: (at) => {
      const on: OnFace = (u, v) => at(u * 0.96, v * 0.96, 0.2);
      return <path class="forces-diamond" d={diamond(on, 0.3)} />;
    },
  };
  if (up === 0) return [slab];
  return [
    {
      id: "shaft",
      box: cellBox(x, y, z, z + up - 0.2, 0.24),
      color: `color-mix(in oklab, ${LIFT} 45%, var(--board-cell))`,
    },
    slab,
  ];
};

// ---- the scenes -----------------------------------------------------

type Frame = { items: IsoItem[] };
type Scene = { w: number; h: number; top: number; frames: Frame[] };

const RISE = ground(["3200", "2000", "0000", "0000"]);

const SCENES: Scene[] = [
  {
    w: 4,
    h: 4,
    top: 3.5,
    frames: [
      {
        items: [
          ...RISE,
          flagOn([0, 1, 2]),
          plate(3, 0, 0, false),
          ...lift(1, 1, 0, 0),
          crateOn("crate", [3, 1, 0]),
          walkerOn([3, 2, 0], { dir: "U" }),
        ],
      },
      {
        items: [
          ...RISE,
          flagOn([0, 1, 2]),
          plate(3, 0, 0, true),
          ...lift(1, 1, 0, 1),
          crateOn("crate", [3, 0, 0.05]),
          walkerOn([3, 1, 0], { dir: "U" }),
        ],
      },
    ],
  },
];

function One({ scene, n }: { scene: Scene; n: number }) {
  const [at, setAt] = useState(0);
  const { items } = scene.frames[at] as Frame;
  return (
    <div class="forces__one">
      <h4>{n}</h4>
      <IsoBoard
        w={scene.w}
        h={scene.h}
        top={scene.top}
        items={items}
        name={`${n}`}
        review
      >
        <div class="forces__frames">
          {scene.frames.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={at === i}
              onClick={() => setAt(i)}
            >
              {"ABCDE"[i]}
            </button>
          ))}
        </div>
      </IsoBoard>
    </div>
  );
}

// ---- one room to play in ------------------------------------------------

// A made-up game that tries out RoomBoard before the first type is built on
// it: a tap sends the crate flying to the other end of its row, with whoever
// stands on it, and there it drops. The hole at the back is a dead end.

const HALL_GROUND = ["300020", "100002", "000000"];
const HALL = parseRoom(
  {
    ground: HALL_GROUND,
    items: ["F.....", "B.....", ".S...."],
  },
  { B: [1, 1] },
) as Room;
const HOME = HALL.items.indexOf("B");
const AWAY = HOME + 4;

type Hall = { at: number; crate: number };
const heightIn = ({ crate }: Hall, cell: number) =>
  topOf(HALL, [{ cell: crate, z: HALL.ground[crate] ?? 0 }], cell);

const hall: RoomGame<Hall> = {
  start: { at: HALL.start, crate: HOME },
  key: (s) => `${s.at} ${s.crate}`,
  moves: (s) => {
    const all: Move<Hall>[] = DIRS.flatMap((letter) => {
      const to = beside(HALL, s.at, letter);
      return to >= 0 && canWalk(heightIn(s, s.at), heightIn(s, to))
        ? [{ letter, state: { ...s, at: to }, isUse: false }]
        : [];
    });
    const crate = s.crate === HOME ? AWAY : HOME;
    if (s.at !== crate) {
      const at = s.at === s.crate ? crate : s.at;
      all.push({ letter: "1", state: { at, crate }, isUse: true });
    }
    return all;
  },
  isWon: (s) => s.at === HALL.flag,
};

/** Level at the height of the ledge; up to it first, or down from it last. */
const flight = (to: number): Spot[] =>
  to === AWAY
    ? [
        { x: -4, y: 0, z: 1 },
        { x: 0, y: 0, z: 1 },
      ]
    : [
        { x: 4, y: 0, z: -1 },
        { x: 4, y: 0, z: 0 },
      ];

function Try() {
  const [keys, setKeys] = useState({ undo: 0, reset: 0, hint: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const press = (key: keyof typeof keys) => () =>
    setKeys((k) => ({ ...k, [key]: k[key] + 1 }));
  const at = (cell: number) =>
    [cell % HALL.w, Math.floor(cell / HALL.w)] as const;
  return (
    <div class="forces__one">
      <h4>2</h4>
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
        w={HALL.w}
        h={HALL.h}
        top={4.5}
        name="2"
        say={(look) => look.moves.slice(-1)}
        cellOf={(s, id) =>
          id === "crate"
            ? s.crate
            : HALL.ground.findIndex((_, i) => id === `cell ${at(i).join(" ")}`)
        }
        under={(s) =>
          s.at === s.crate ? "crate" : `cell ${at(s.at).join(" ")}`
        }
        letterOfTap={(s, id) =>
          id === "crate" && !DIRS.some((d) => beside(HALL, s.at, d) === s.crate)
            ? "1"
            : undefined
        }
        letterOfKey={(_, e) => (e.key === "1" ? "1" : undefined)}
        items={({ state, moves, bump }) => {
          const via = moves.endsWith("1") ? flight(state.crate) : undefined;
          const isRider = state.at === state.crate;
          const dirOf = (letter = "") => DIRS.find((d) => d === letter);
          const lean = dirOf(bump?.letter);
          const last = [...moves].reverse().find(dirOf);
          return [
            ...ground(HALL_GROUND),
            flagOn([...at(HALL.flag), 3]),
            {
              ...crateOn("crate", [
                ...at(state.crate),
                HALL.ground[state.crate] ?? 0,
              ]),
              via,
            },
            {
              ...walkerOn([...at(state.at), heightIn(state, state.at)], {
                dir: lean ?? dirOf(last) ?? "R",
                bump: bump && lean ? { dir: lean, n: bump.n } : null,
              }),
              via: isRider ? via : undefined,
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

export const ForcesSpecimen = () => (
  <div class="forces">
    {SCENES.map((scene, i) => (
      <One key={i} scene={scene} n={i + 1} />
    ))}
    <Try />
  </div>
);
