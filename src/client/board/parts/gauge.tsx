import { useId } from "preact/hooks";
import "./gauge.css";

// How high the water stands: the heights a valve can show, the present one
// marked. It moves together with the water on the board. Drawn once for every
// type that has water.

const HIGH = 14;
const BOTTOM = 40;

/** `max`: the highest the water can stand. */
export function Gauge({ water, max }: { water: number; max: number }) {
  const inside = useId();
  return (
    <svg
      class="water-gauge"
      viewBox="0 0 34 48"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        class="water-gauge__glass"
        x={3}
        y={3}
        width={13}
        height={42}
        rx={4}
      />
      <clipPath id={inside}>
        <rect x={4} y={4} width={11} height={40} rx={3} />
      </clipPath>
      <g clip-path={`url(#${inside})`}>
        <rect
          class="water-gauge__fill"
          x={4}
          y={BOTTOM - max * HIGH}
          width={11}
          height={max * HIGH + 4}
          style={{ transform: `translateY(${(max - water) * HIGH}px)` }}
        />
      </g>
      {[0, 1, 2].map((level) => {
        const y = BOTTOM - level * HIGH;
        return (
          <g
            key={level}
            class={
              level === water
                ? "water-gauge__level is-on"
                : "water-gauge__level"
            }
          >
            <path d={`M12 ${y}H18`} />
            <text x={26} y={y + 4.2}>
              {level}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
