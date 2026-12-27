import { type Paper, spread } from "../../../core/types/ink-sim.ts";
import { WallBlocks } from "../../board/WallBlocks";
import { inkOf, type Setup, spotOf } from "./logic.ts";
import "./shapes.css";

// The drawings of Days Ago, shared by the view and the guide, in cell units.

/** Right, down, left, up: one further is a quarter turn to the right. */
const WAYS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
const wayOf = (dir: number) => WAYS[dir % 4] as (typeof WAYS)[number];

/**
 * The outline of some cells as one shape: `inset` inside their border, every
 * corner rounded; cells that only touch at a corner stay apart. (WallBlocks'
 * path has seams between its cells, which an edge line would show.)
 */
export function outline(w: number, cells: number[], inset: number): string {
  const own = new Set(cells);
  const has = (x: number, y: number) => x >= 0 && x < w && own.has(y * w + x);
  const side = (x: number, y: number, dir: number) => `${x},${y},${dir % 4}`;
  // Every side from a corner on in a direction, with its cell on the right.
  const sides = new Set<string>();
  for (const cell of own) {
    const [x, y] = [cell % w, Math.floor(cell / w)];
    if (!has(x, y - 1)) sides.add(side(x, y, 0));
    if (!has(x + 1, y)) sides.add(side(x + 1, y, 1));
    if (!has(x, y + 1)) sides.add(side(x + 1, y + 1, 2));
    if (!has(x - 1, y)) sides.add(side(x, y + 1, 3));
  }
  const r = Math.min(0.34, 0.5 - inset);
  const at = (x: number, y: number) => `${+x.toFixed(3)} ${+y.toFixed(3)}`;
  let d = "";
  for (const first of sides) {
    let [x, y, dir] = first.split(",").map(Number) as [number, number, number];
    let pen = "M";
    do {
      const from = dir;
      const [ax, ay] = wayOf(from);
      x += ax;
      y += ay;
      // To the right first: where two loops meet, each stays on its own cell.
      dir += [1, 0, 3].find((turn) => sides.has(side(x, y, from + turn))) ?? 0;
      sides.delete(side(x, y, dir));
      if (dir === from) continue;
      const [bx, by] = wayOf(dir);
      const [mx, my] = wayOf(from + 1);
      const [nx, ny] = wayOf(dir + 1);
      const cx = x + inset * (mx + nx);
      const cy = y + inset * (my + ny);
      d +=
        `${pen}${at(cx - r * ax, cy - r * ay)}` +
        `Q${at(cx, cy)} ${at(cx + r * bx, cy + r * by)}`;
      pen = "L";
    } while (side(x, y, dir) !== first);
    d += "Z";
  }
  return d;
}

/** A drop with how many days ago it fell, its middle at 0, 0. */
export function Drop({ age, kind }: { age: number; kind?: "wrong" | "used" }) {
  return (
    <g class={kind ? `ink-drop is-${kind}` : "ink-drop"}>
      <path
        class="ink-drop__body"
        d="M0 -0.38C0.08 -0.23 0.29 -0.11 0.29 0.08A0.29 0.29 0 0 1 -0.29 0.08C-0.29 -0.11 -0.08 -0.23 0 -0.38Z"
      />
      <text class="ink-drop__no" y={0.09}>
        {age}
      </text>
    </g>
  );
}

/** The same drop among HTML; its size comes from CSS. */
export const DropSign = (props: { age: number; kind?: "wrong" | "used" }) => (
  <svg class="ink-sign" viewBox="-0.36 -0.42 0.72 0.84" aria-hidden="true">
    <Drop {...props} />
  </svg>
);

/**
 * How far a drop that fell `age` days ago has gone where nothing holds it: its
 * cells, and on the way to the right the steps to count. For the guide: only
 * `days` cells far, below 0 nothing at all, and the drop with the number `no`.
 */
export function Reach({
  age,
  days = age,
  no = age,
}: {
  age: number;
  days?: number;
  no?: number;
}) {
  const w = 2 * age + 1;
  const open = { w, h: w, cells: Array<string>(w * w).fill(".") };
  const cells = spread(open, age * w + age, age);
  const stepsTo = (cell: number) =>
    Math.abs((cell % w) - age) + Math.abs(Math.floor(cell / w) - age);
  const isOff = (steps: number) => (steps > days ? "is-off" : undefined);
  // Each cell on its own, as it is the cells one counts.
  return (
    <g class="ink-reach">
      {cells.map((cell) => (
        <rect
          key={cell}
          class={isOff(stepsTo(cell))}
          x={(cell % w) + 0.04}
          y={Math.floor(cell / w) + 0.04}
          width={0.92}
          height={0.92}
          rx={0.14}
        />
      ))}
      {Array.from({ length: age }, (_, i) => (
        <text key={i} class={isOff(i + 1)} x={age + 1.5 + i} y={age + 0.54}>
          {i + 1}
        </text>
      ))}
      {/* Larger than its cell: these are small pictures */}
      {days >= 0 && (
        <g transform={`translate(${age + 0.5} ${age + 0.4}) scale(1.75)`}>
          <g key={no} class={no === age ? "ink-reach__drop" : undefined}>
            <Drop age={no} />
          </g>
        </g>
      )}
    </g>
  );
}

/**
 * The ink of drop `k`: a shape for each day, the later ones over the earlier,
 * so that a day more or less only fades one in or out. Its edge lies a little
 * more inside than that of the drop before, to be seen beside it.
 */
function Spot({
  paper,
  cell,
  k,
  ago,
}: {
  paper: Paper;
  cell: number;
  k: number;
  ago: number;
}) {
  const { w, ages } = paper;
  const age = ages[k] ?? 0;
  return (
    <g class="ink-spot">
      {Array.from({ length: age + 1 }, (_, day) => (
        <path
          key={day}
          class={day <= age - ago ? "ink-spot__day is-on" : "ink-spot__day"}
          style={{
            "--ink-day": day,
            transformOrigin: `${(cell % w) + 0.5}px ${Math.floor(cell / w) + 0.5}px`,
          }}
          d={outline(w, spread(paper, cell, day), 0.05 + 0.03 * k)}
        />
      ))}
    </g>
  );
}

/**
 * The paper with today's ink, pale, and over it the drops that are placed with
 * their own ink as it was `ago` days before today. Ink on clean paper shows as
 * an error, and so does the drop it comes from.
 */
export function Scene({
  paper,
  setup,
  ago = 0,
}: {
  paper: Paper;
  setup: Setup;
  ago?: number;
}) {
  const { w, h, cells, ages } = paper;
  const today = cells.flatMap((c, cell) => (c === "o" ? [cell] : []));
  const { spill } = inkOf(paper, setup, ago);
  const drops = setup.flatMap((cell, k) =>
    cell === null ? [] : [{ cell, k }],
  );
  const lines =
    Array.from({ length: w - 1 }, (_, i) => `M${i + 1} 0V${h}`).join("") +
    Array.from({ length: h - 1 }, (_, i) => `M0 ${i + 1}H${w}`).join("");
  return (
    <g class="ink-scene">
      <path class="ink-today" d={outline(w, today, 0.03)} />
      {drops.map(({ cell, k }) => (
        <Spot key={`${k} ${cell}`} paper={paper} cell={cell} k={k} ago={ago} />
      ))}
      {spill.length > 0 && (
        <path class="ink-spill" d={outline(w, spill, 0.07)} />
      )}
      {/* The Grid's own lie under the ink */}
      <path class="ink-lines" d={lines} />
      <WallBlocks board={{ w, h, walls: cells.map((c) => c === "#") }} />
      {drops.map(({ cell, k }) => {
        const isWrong = spotOf(paper, setup, k, ago).some((at) =>
          spill.includes(at),
        );
        return (
          <g
            key={`${k} ${cell}`}
            transform={`translate(${(cell % w) + 0.5} ${Math.floor(cell / w) + 0.5})`}
          >
            <g
              class={
                (ages[k] ?? 0) < ago ? "ink-fallen is-later" : "ink-fallen"
              }
            >
              <Drop age={ages[k] ?? 0} kind={isWrong ? "wrong" : undefined} />
            </g>
          </g>
        );
      })}
    </g>
  );
}
