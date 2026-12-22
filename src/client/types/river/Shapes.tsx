import type { ComponentChildren } from "preact";
import {
  hullOf,
  type Kind,
  type Layout,
  type RiverData,
  seatX,
} from "./logic.ts";
import "../../board/board.css";
import "./shapes.css";

// The river board's drawings, for the view and the guide. Every character
// fills a box of side 1 around (0, 0).

const Eyes = ({ y = 0, gap = 0.15 }: { y?: number; gap?: number }) => (
  <>
    <circle class="river-ink" cx={-gap} cy={y} r={0.045} />
    <circle class="river-ink" cx={gap} cy={y} r={0.045} />
  </>
);

/** A face over a pair of shoulders; the hair comes on top. */
const Person = ({
  shirt,
  children,
}: {
  shirt: string;
  children: ComponentChildren;
}) => (
  <>
    <path
      class={shirt}
      d="M-0.36 0.46C-0.36 0.24 -0.2 0.18 0 0.18C0.2 0.18 0.36 0.24 0.36 0.46Z"
    />
    <circle class="river-skin" cy={-0.08} r={0.27} />
    <Eyes y={-0.05} gap={0.1} />
    {children}
  </>
);

const LOOKS: Record<Kind, () => ComponentChildren> = {
  man: () => (
    <Person shirt="river-shirt-a">
      <path
        class="river-hair"
        d="M-0.28 -0.1C-0.32 -0.34 -0.14 -0.44 0.04 -0.42C0.22 -0.42 0.31 -0.28 0.28 -0.1C0.24 -0.2 0.14 -0.24 0 -0.23C-0.14 -0.24 -0.24 -0.2 -0.28 -0.1Z"
      />
      <path
        class="river-hair"
        d="M-0.13 0.07C-0.07 0.01 -0.03 0.02 0 0.04C0.03 0.02 0.07 0.01 0.13 0.07C0.07 0.11 0.03 0.1 0 0.08C-0.03 0.1 -0.07 0.11 -0.13 0.07Z"
      />
    </Person>
  ),
  woman: () => (
    <>
      <path
        class="river-hair"
        d="M-0.31 0.2C-0.37 -0.1 -0.36 -0.43 0 -0.43C0.36 -0.43 0.37 -0.1 0.31 0.2Z"
      />
      <Person shirt="river-shirt-b">
        <path
          class="river-hair"
          d="M-0.28 -0.06C-0.29 -0.3 -0.12 -0.38 0 -0.38C0.14 -0.38 0.29 -0.3 0.28 -0.06C0.18 -0.12 0.06 -0.2 0.02 -0.27C-0.04 -0.18 -0.18 -0.1 -0.28 -0.06Z"
        />
        <path class="river-line" d="M-0.07 0.06C-0.03 0.1 0.03 0.1 0.07 0.06" />
      </Person>
    </>
  ),
  child: () => (
    <g transform="translate(0 0.07) scale(0.86)">
      <Person shirt="river-shirt-c">
        <path
          class="river-cap"
          d="M-0.29 -0.14C-0.29 -0.34 -0.16 -0.42 0 -0.42C0.16 -0.42 0.29 -0.34 0.29 -0.14H0.42C0.42 -0.08 0.36 -0.07 0.3 -0.07H-0.27C-0.29 -0.09 -0.29 -0.12 -0.29 -0.14Z"
        />
        <path
          class="river-line"
          d="M-0.08 0.05C-0.03 0.11 0.03 0.11 0.08 0.05"
        />
      </Person>
    </g>
  ),
  wolf: () => (
    <>
      <path
        class="river-wolf"
        d="M-0.36 -0.44L-0.12 -0.27H0.12L0.36 -0.44L0.38 -0.02L0.44 0.14L0.26 0.2L0.1 0.42H-0.1L-0.26 0.2L-0.44 0.14L-0.38 -0.02Z"
      />
      <path
        class="river-pale"
        d="M-0.24 0.12C-0.12 0.12 -0.08 0 0 0C0.08 0 0.12 0.12 0.24 0.12L0.1 0.4H-0.1Z"
      />
      <path
        class="river-line"
        d="M-0.24 -0.13L-0.1 -0.07M0.24 -0.13L0.1 -0.07"
      />
      <Eyes y={-0.03} gap={0.16} />
      <path class="river-ink" d="M-0.08 0.27H0.08L0 0.37Z" />
    </>
  ),
  dog: () => (
    <>
      <rect
        class="river-dog"
        x={-0.31}
        y={-0.39}
        width={0.62}
        height={0.78}
        rx={0.28}
      />
      <path
        class="river-dog-ear"
        d="M-0.24 -0.37C-0.44 -0.36 -0.46 -0.12 -0.42 0.08C-0.4 0.18 -0.28 0.16 -0.26 0.06C-0.25 -0.08 -0.2 -0.2 -0.14 -0.33Z"
      />
      <path
        class="river-dog-ear"
        d="M0.24 -0.37C0.44 -0.36 0.46 -0.12 0.42 0.08C0.4 0.18 0.28 0.16 0.26 0.06C0.25 -0.08 0.2 -0.2 0.14 -0.33Z"
      />
      <ellipse class="river-pale" cy={0.18} rx={0.2} ry={0.16} />
      <Eyes y={-0.06} gap={0.12} />
      <ellipse class="river-ink" cy={0.1} rx={0.08} ry={0.055} />
      <path
        class="river-line"
        d="M0 0.14V0.22M-0.08 0.22C-0.05 0.27 0.05 0.27 0.08 0.22"
      />
    </>
  ),
  cat: () => (
    <>
      <path
        class="river-cat"
        d="M-0.34 -0.4L-0.13 -0.27C-0.05 -0.29 0.05 -0.29 0.13 -0.27L0.34 -0.4L0.38 0.02C0.38 0.24 0.2 0.38 0 0.38C-0.2 0.38 -0.38 0.24 -0.38 0.02Z"
      />
      <path
        class="river-line"
        d="M0 -0.27V-0.17M-0.09 -0.26V-0.19M0.09 -0.26V-0.19"
      />
      <Eyes y={0} gap={0.16} />
      <path class="river-ink" d="M-0.05 0.1H0.05L0 0.16Z" />
      <path
        class="river-line"
        d="M0 0.15C-0.02 0.22 -0.08 0.22 -0.1 0.19M0 0.15C0.02 0.22 0.08 0.22 0.1 0.19M-0.2 0.12L-0.44 0.07M-0.2 0.18L-0.43 0.21M0.2 0.12L0.44 0.07M0.2 0.18L0.43 0.21"
      />
    </>
  ),
  goat: () => (
    <>
      <path
        class="river-horn"
        d="M-0.13 -0.24C-0.16 -0.4 -0.26 -0.46 -0.36 -0.44C-0.3 -0.38 -0.27 -0.3 -0.25 -0.2ZM0.13 -0.24C0.16 -0.4 0.26 -0.46 0.36 -0.44C0.3 -0.38 0.27 -0.3 0.25 -0.2Z"
      />
      <path
        class="river-goat"
        d="M-0.24 -0.12C-0.36 -0.14 -0.45 -0.08 -0.46 0C-0.38 0.04 -0.28 0.02 -0.22 -0.02ZM0.24 -0.12C0.36 -0.14 0.45 -0.08 0.46 0C0.38 0.04 0.28 0.02 0.22 -0.02Z"
      />
      <path class="river-goat" d="M-0.08 0.28L0 0.47L0.08 0.28Z" />
      <path
        class="river-goat"
        d="M-0.26 -0.1C-0.26 -0.24 -0.14 -0.3 0 -0.3C0.14 -0.3 0.26 -0.24 0.26 -0.1C0.26 0.1 0.16 0.32 0 0.32C-0.16 0.32 -0.26 0.1 -0.26 -0.1Z"
      />
      <Eyes y={-0.06} gap={0.13} />
      <path class="river-line" d="M-0.05 0.17L0 0.21L0.05 0.17M0 0.21V0.25" />
    </>
  ),
  cabbage: () => (
    <>
      <path
        class="river-leaf-out"
        d="M0 0.42C-0.28 0.44 -0.48 0.24 -0.44 0C-0.46 -0.2 -0.28 -0.36 -0.1 -0.36C0.02 -0.44 0.2 -0.4 0.28 -0.28C0.44 -0.2 0.48 0 0.42 0.12C0.4 0.32 0.22 0.44 0 0.42Z"
      />
      <path
        class="river-leaf-in"
        d="M0 0.34C-0.2 0.34 -0.32 0.18 -0.3 0C-0.3 -0.18 -0.14 -0.28 0 -0.28C0.16 -0.28 0.3 -0.16 0.3 0C0.32 0.18 0.2 0.34 0 0.34Z"
      />
      <path
        class="river-vein"
        d="M0 0.34V-0.12M0 0.2C-0.08 0.16 -0.16 0.08 -0.18 -0.02M0 0.2C0.08 0.16 0.16 0.08 0.18 -0.02M0 0.02C-0.05 0 -0.08 -0.06 -0.09 -0.12M0 0.02C0.05 0 0.08 -0.06 0.09 -0.12"
      />
    </>
  ),
};

/** The characters' size, and the box around one. */
const SIZE = 0.8;
export const WHO_BOX = `${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`;

/** A character; `rower`: with an oar at the shoulder. */
export const Who = ({ kind, rower }: { kind: Kind; rower?: boolean }) => (
  <g class="river-who" transform={`scale(${SIZE})`}>
    {LOOKS[kind]()}
    {rower && (
      <g class="river-oar" transform="translate(0.38 -0.12) rotate(14)">
        <path class="river-oar__pole" d="M0 -0.02V0.5" />
        <rect
          class="river-oar__blade"
          x={-0.085}
          y={-0.36}
          width={0.17}
          height={0.36}
          rx={0.085}
        />
      </g>
    )}
  </g>
);

/** The banks and the water between them. */
export function Land({ l }: { l: Layout }) {
  const { x, y, w, h } = l.water;
  // Clear of the boat and the arrow, which keep to the middle.
  const waves = l.wide ? [0.1, 0.23, 0.8, 0.92] : [0.16, 0.38, 0.62, 0.86];
  return (
    <>
      <rect class="river-bank" width={l.w} height={l.h} rx={0.24} />
      <rect class="river-water" x={x} y={y} width={w} height={h} />
      <path
        class="river-shore"
        d={
          l.wide
            ? `M${x} 0V${h}M${x + w} 0V${h}`
            : `M0 ${y}H${w}M0 ${y + h}H${w}`
        }
      />
      {waves.map((at, i) => (
        <path
          key={at}
          class="river-wave"
          d={[i % 2 ? 0.35 : 0.8, w - (i % 2 ? 1.3 : 0.95)]
            .map((dx) => `M${x + dx} ${y + at * h}q0.12 -0.12 0.24 0t0.24 0`)
            .join("")}
        />
      ))}
    </>
  );
}

/** The boat's free seats; the first `taken` have someone. */
export const Seats = ({ d, taken }: { d: RiverData; taken: number }) => (
  <>
    {Array.from({ length: d.boat }, (_, i) => (
      <circle
        key={i}
        class={i < taken ? "river-seat is-taken" : "river-seat"}
        cx={seatX(d, i)}
        cy={-0.02}
        r={0.25}
      />
    ))}
  </>
);

/** The boat's side, in front of them. */
export function Hull({ d }: { d: RiverData }) {
  const half = hullOf(d);
  return (
    <>
      <path
        class="river-hull"
        d={`M${-half} 0.22H${half}L${half - 0.24} 0.5A0.2 0.2 0 0 1 ${half - 0.42} 0.6H${0.42 - half}A0.2 0.2 0 0 1 ${0.24 - half} 0.5Z`}
      />
      <path class="river-hull__rim" d={`M${0.05 - half} 0.24H${half - 0.05}`} />
    </>
  );
}

/** The button that rows, pointing up; turn it to point ahead (`turnOf`). */
export const Arrow = () => (
  <>
    <circle class="river-go" r={0.36} />
    <path
      class="river-go__arrow"
      d="M0 0.17V-0.17M-0.14 -0.04L0 -0.18L0.14 -0.04"
    />
  </>
);
