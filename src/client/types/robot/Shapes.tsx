import type { ComponentChildren } from "preact";
import { type Color, floorAt, hasStar } from "../../../core/types/robot-sim.ts";
import { colorOf, commandOf, type Frame, PLAIN, TILE } from "./logic.ts";
import "../../board/board.css";
import "./shapes.css";

// The robot board's drawings, shared by the view and the guide: the floor in
// cell units, the program's tiles in panel units, each around its middle.
// Every floor color has a mark of its own too, on the floor and on a command.

const MARKS: Record<Color, string> = {
  r: "M0 -0.1A0.1 0.1 0 1 1 0 0.1A0.1 0.1 0 1 1 0 -0.1Z",
  g: "M0 -0.11L0.115 0.09H-0.115Z",
  b: "M-0.09 -0.09H0.09V0.09H-0.09Z",
};

function Mark({ color, x, y }: { color: Color; x: number; y: number }) {
  return (
    <path
      class="robot-mark"
      d={MARKS[color]}
      transform={`translate(${x} ${y})`}
    />
  );
}

/** The floor plan: a tile per cell, nothing where there is no floor. */
export function Floor({ rows, marks }: { rows: string[]; marks: boolean }) {
  return (
    <g class="robot-floor">
      {rows.flatMap((row, y) =>
        [...row].map((_, x) => {
          const color = floorAt(rows, x, y);
          return (
            color && (
              <g
                key={`${x} ${y}`}
                class={`robot-cell is-${color}`}
                transform={`translate(${x} ${y})`}
              >
                <rect x={0.03} y={0.03} width={0.94} height={0.94} rx={0.14} />
                {marks && <Mark color={color} x={0.81} y={0.81} />}
              </g>
            )
          );
        }),
      )}
    </g>
  );
}

/** The stars; one that is taken goes. */
export function Stars({
  rows,
  taken,
}: {
  rows: string[];
  taken: Frame["taken"];
}) {
  return (
    <>
      {rows.flatMap((row, y) =>
        [...row].map(
          (_, x) =>
            hasStar(rows, x, y) && (
              <g
                key={`${x} ${y}`}
                transform={`translate(${x + 0.5} ${y + 0.5})`}
              >
                <path
                  class={
                    taken.has(`${x} ${y}`)
                      ? "robot-star is-taken"
                      : "robot-star"
                  }
                  d={STAR}
                />
              </g>
            ),
        ),
      )}
    </>
  );
}

/** The robot, looking north: its eyes and its nose are in front. */
export function Robot() {
  return (
    <g class="robot-body">
      <path class="robot-body__nose" d="M-0.13 -0.25L0 -0.385L0.13 -0.25Z" />
      <rect
        class="robot-body__wheel"
        x={-0.38}
        y={-0.17}
        width={0.76}
        height={0.36}
        rx={0.08}
      />
      <rect
        class="robot-body__box"
        x={-0.29}
        y={-0.29}
        width={0.58}
        height={0.58}
        rx={0.15}
      />
      <circle class="robot-body__eye" cx={-0.12} cy={-0.11} r={0.075} />
      <circle class="robot-body__eye" cx={0.12} cy={-0.11} r={0.075} />
    </g>
  );
}

/** The robot at a frame's place; it glides and turns there. */
export function RobotAt({ at, fell }: { at: Frame; fell?: boolean }) {
  return (
    <g
      class="robot-go"
      style={{ transform: `translate(${at.x + 0.5}px, ${at.y + 0.5}px)` }}
    >
      <g class="robot-go" style={{ transform: `rotate(${at.angle}deg)` }}>
        <g class={fell ? "robot-fall is-on" : "robot-fall"}>
          <Robot />
        </g>
      </g>
    </g>
  );
}

const SIGNS: Record<string, string> = {
  F: "M0 0.24V-0.22M-0.17 -0.06L0 -0.23L0.17 -0.06",
  L: "M0.17 0.24V0.03A0.15 0.15 0 0 0 0.02 -0.12H-0.2M-0.07 -0.26L-0.21 -0.12L-0.07 0.02",
  R: "M-0.17 0.24V0.03A0.15 0.15 0 0 1 -0.02 -0.12H0.2M0.07 -0.26L0.21 -0.12L0.07 0.02",
};

/** A row's number, as its badge and as the command that runs it. */
export function RowNumber({ n }: { n: string }) {
  return (
    <g class="robot-row-number">
      <circle r={0.27} />
      <text y={0.01}>{n}</text>
    </g>
  );
}

/** What a slot holds: a command, with its color behind it. */
export function Code({ code }: { code: string }) {
  const color = colorOf(code);
  const command = commandOf(code);
  const sign = SIGNS[command];
  const half = TILE / 2;
  return (
    <g class={color ? `robot-code is-${color}` : "robot-code"}>
      <rect
        class="robot-code__tile"
        x={-half}
        y={-half}
        width={TILE}
        height={TILE}
        rx={0.18}
      />
      {color && (
        <Mark
          color={color}
          x={command ? half - 0.16 : 0}
          y={command ? half - 0.16 : 0}
        />
      )}
      {sign && <path class="robot-code__sign" d={sign} />}
      {command && !sign && <RowNumber n={command} />}
    </g>
  );
}

/** What a tool of the panel shows; "" empties a slot, PLAIN is a white tile. */
export function Tool({ tool }: { tool: string }) {
  return (
    <>
      <Code code={tool === PLAIN ? "" : tool} />
      {tool === "" && (
        <path
          class="robot-erase"
          d="M-0.1 -0.2H0.25V0.2H-0.1L-0.29 0ZM0 -0.08L0.16 0.08M0.16 -0.08L0 0.08"
        />
      )}
    </>
  );
}

/** A star's outline, around its middle. */
export const STAR =
  "M0 -0.27L0.079 -0.109L0.257 -0.083L0.128 0.042L0.159 0.218L0 0.135L-0.159 0.218L-0.128 0.042L-0.257 -0.083L-0.079 -0.109Z";

/** A place on the panel. */
export function Put({
  x,
  y,
  class: cls,
  children,
}: {
  x: number;
  y: number;
  class?: string;
  children: ComponentChildren;
}) {
  return (
    <g class={cls} transform={`translate(${x} ${y})`}>
      {children}
    </g>
  );
}
