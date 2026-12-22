import type { ComponentChildren } from "preact";
import { DELTA, type Dir } from "../../board/steps";
import "./shapes.css";

// The crates board's drawings, shared by the view and the guide, in cell
// units (a cell spans 0..1). A crate on a spot changes colour and shows a
// check instead of its planks, so the change never rests on colour alone.

/** Puts its children on cell `i` of a board `w` wide; moves glide there. */
export function At({
  i,
  w,
  children,
}: {
  i: number;
  w: number;
  children: ComponentChildren;
}) {
  return (
    <g
      class="push-at"
      style={{ transform: `translate(${i % w}px, ${Math.floor(i / w)}px)` }}
    >
      {children}
    </g>
  );
}

/** A marked spot. */
export function Spot() {
  return (
    <g class="push-spot">
      <rect
        class="push-spot__ring"
        x={0.16}
        y={0.16}
        width={0.68}
        height={0.68}
        rx={0.14}
      />
      <circle class="push-spot__dot" cx={0.5} cy={0.5} r={0.09} />
    </g>
  );
}

/** `stuck`: it can't reach any spot again; its planks cross and turn red. */
export function Crate({ on, stuck }: { on: boolean; stuck?: boolean }) {
  const state = on ? " is-on" : stuck ? " is-stuck" : "";
  return (
    <g class={`push-crate${state}`}>
      <rect
        class="push-crate__box"
        x={0.11}
        y={0.11}
        width={0.78}
        height={0.78}
        rx={0.13}
      />
      <g class="push-crate__planks">
        <rect x={0.24} y={0.24} width={0.52} height={0.52} rx={0.04} />
        <path d="M0.26 0.74L0.74 0.26" />
        {stuck && <path d="M0.26 0.26L0.74 0.74" />}
      </g>
      <path class="push-crate__check" d="M0.33 0.52L0.45 0.64L0.68 0.38" />
    </g>
  );
}

/** The player: a round figure whose eyes look the way it last went. */
export function Player({ dir }: { dir: Dir }) {
  const [dx, dy] = DELTA[dir];
  return (
    <g class="push-player">
      <circle class="push-player__body" cx={0.5} cy={0.5} r={0.33} />
      <g
        class="push-player__eyes"
        style={{ transform: `translate(${dx * 0.09}px, ${dy * 0.09}px)` }}
      >
        <circle cx={0.4} cy={0.48} r={0.062} />
        <circle cx={0.6} cy={0.48} r={0.062} />
      </g>
    </g>
  );
}
