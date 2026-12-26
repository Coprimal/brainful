import { BASE, cellBox, type Point } from "../../../core/iso.ts";
import { facesOf, line, xy } from "../faces.ts";
import { type At, type IsoItem, roundness } from "../IsoPicture";
import "./sink.css";

// A cell that sinks under each step, like a pile of cushions, drawn once for
// every type that has one.

const SOFT = "color-mix(in oklab, var(--board-key-2) 46%, var(--board-cell))";

/** Where the dots sit: as many as the steps a cell can still sink. */
const DOTS: readonly (readonly number[])[] = [
  [],
  [0.5],
  [0.33, 0.67],
  [0.28, 0.5, 0.72],
];

/** `at` counts from the top: that is where a floor that sinks is. */
function Cushions({ at, high }: { at: At; high: number }) {
  const [a, b] = [0.13, 0.87];
  const sides = facesOf((x, y, z) => at(x, y, z - high), 1, high).slice(0, 2);
  const seam: Point[] = [at(a, a, 0), at(b, a, 0), at(b, b, 0), at(a, b, 0)];
  return (
    <>
      {sides.map((on, i) =>
        Array.from({ length: high }, (_, step) => {
          const [from, to] = [on(0, step / high), on(1, step / high)];
          const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + 5 };
          return (
            <path
              key={`${i} ${step}`}
              class="sink-fold"
              d={`M${xy(from)}Q${xy(mid)} ${xy(to)}`}
            />
          );
        }),
      )}
      <path
        class={high ? "sink-seam" : "sink-seam is-worn"}
        d={`${line(seam)}Z`}
      />
      {DOTS[high]?.map((u) => {
        const p = at(u, u, 0);
        return (
          <ellipse
            key={u}
            class="sink-dot"
            cx={p.x}
            cy={p.y}
            rx={6.5}
            ry={6.5 * roundness(at)}
          />
        );
      })}
    </>
  );
}

/** A cushion for every step it is high; worn down it is a flat cloth. */
export const softOn = (
  id: string,
  [x, y, high]: readonly [number, number, number],
): IsoItem => ({
  id,
  box: cellBox(x, y, -BASE, high),
  grows: true,
  color: SOFT,
  deco: (at) => <Cushions at={at} high={high} />,
});
