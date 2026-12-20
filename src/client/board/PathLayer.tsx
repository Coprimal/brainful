import type { JSX } from "preact";
import { useRef } from "preact/hooks";

export type PathCell = [number, number];

/**
 * Polyline through cell centers with a tint on visited cells. Segments added
 * after the first paint animate with the `draw` keyframe; `animate={false}`
 * disables that.
 */
export function PathLayer({
  cells,
  animate = true,
}: {
  cells: PathCell[];
  animate?: boolean;
}): JSX.Element {
  // key -> animates. Pruned each render so a retracted then re-added segment replays.
  const seen = useRef<Map<string, boolean> | null>(null);
  const first = seen.current === null;
  const next = new Map<string, boolean>();
  const segments = cells.slice(1).map((c, i) => {
    const p = cells[i] as PathCell;
    const key = `${p[0]},${p[1]}-${c[0]},${c[1]}`;
    const anim = seen.current?.get(key) ?? (!first && animate);
    next.set(key, anim);
    return { key, p, c, anim };
  });
  seen.current = next;
  const head = cells[cells.length - 1];

  return (
    <g class="bf-path-layer">
      {cells.map(([x, y]) => (
        <rect
          key={`${x},${y}`}
          class="bf-path-tint"
          x={x}
          y={y}
          width={1}
          height={1}
        />
      ))}
      {segments.map(({ key, p, c, anim }) => (
        <line
          key={key}
          class={anim ? "bf-path anim-draw" : "bf-path"}
          x1={p[0] + 0.5}
          y1={p[1] + 0.5}
          x2={c[0] + 0.5}
          y2={c[1] + 0.5}
          pathLength={1}
        />
      ))}
      {head && (
        <circle
          class="bf-path-head"
          cx={head[0] + 0.5}
          cy={head[1] + 0.5}
          r={0.2}
        />
      )}
    </g>
  );
}
