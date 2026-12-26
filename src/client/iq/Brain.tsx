import { useId } from "preact/hooks";
import { above, FOLDS, HALF, PIECES, RAYS, WAVES, waveAt } from "./shape.ts";
import "./brain.css";

const MIRROR = "matrix(-1 0 0 1 200 0)";

/** Both halves of a path of the left one. */
const Both = ({ d, class: name }: { d: string; class?: string }) => (
  <>
    <path class={name} d={d} />
    <path class={name} d={d} transform={MIRROR} />
  </>
);

/**
 * A brain filled up to `level` (0 to 100) like a glass. `flow`: how far the
 * waves have run, in wavelengths; they also run on by themselves (iq.css).
 */
export function Brain({ level, flow = 0 }: { level: number; flow?: number }) {
  const id = useId();
  const y = waveAt(level);
  return (
    <svg
      class="iq-brain"
      viewBox="-20 0 240 168"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={`${id}w`}>
          <path
            class="iq-brain__wave"
            d={WAVES}
            transform={`translate(${-100 * (flow % 1)} ${y})`}
          />
        </clipPath>
        <clipPath id={`${id}h`}>
          <path d={HALF} />
        </clipPath>
      </defs>
      {RAYS.map(({ at, d, color }) => (
        <path
          key={at}
          class="iq-brain__ray"
          d={d}
          data-on={level >= at || undefined}
          style={{ "--ray": `var(--${color})` }}
        />
      ))}
      <Both class="iq-brain__empty" d={HALF} />
      <Both class="iq-brain__fold" d={FOLDS} />
      <g clip-path={`url(#${id}w)`}>
        {PIECES.map(({ top, bottom, seam }, i) => (
          <g
            key={top}
            transform={i ? MIRROR : undefined}
            clip-path={`url(#${id}h)`}
          >
            <path d={HALF} fill={`var(--${bottom})`} />
            <path d={above(seam)} fill={`var(--${top})`} />
            <path class="iq-brain__seam" d={seam} />
          </g>
        ))}
        <Both class="iq-brain__fold iq-brain__fold--full" d={FOLDS} />
      </g>
    </svg>
  );
}
