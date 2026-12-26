import { useEffect, useState } from "preact/hooks";
import "./cheer.css";

// The party on a 3D board when somebody gets where they had to: fireworks over
// it, and with `data-cheer` on the board's wrapper the walkers hop with happy
// eyes (room-pieces.css).

/** How long the fireworks and the hops go on (ms; cheer.css, room-pieces.css). */
const CHEER_MS = 3200;

/**
 * For `data-cheer`: "now" from `wait` ms after the win, once the last move has
 * come to its end, then "over": happy, but still. A hop that went on would
 * start again each time a turn of the board draws the walker anew.
 */
export function useCheer(
  isWon: boolean,
  wait: number,
): "now" | "over" | undefined {
  const [cheer, setCheer] = useState<"now" | "over">();
  useEffect(() => {
    if (!isWon) return;
    const start = setTimeout(() => setCheer("now"), wait);
    const end = setTimeout(() => setCheer("over"), wait + CHEER_MS);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
      setCheer(undefined);
    };
  }, [isWon]); // eslint-disable-line
  return cheer;
}

/** Where each rocket bursts (% of the board), its size, its two colors. */
const BURSTS = [
  { x: 24, y: 26, far: 46, colors: ["key-1", "mark-yellow"] },
  { x: 74, y: 18, far: 54, colors: ["path", "key-2"] },
  { x: 50, y: 12, far: 40, colors: ["key-3", "key-1"] },
  { x: 14, y: 50, far: 38, colors: ["mark-green", "mark-yellow"] },
  { x: 84, y: 46, far: 44, colors: ["key-1", "path"] },
  { x: 42, y: 30, far: 56, colors: ["mark-yellow", "key-3"] },
] as const;
const RAYS = 14;

export const Cheer = () => (
  <div class="cheer" aria-hidden="true">
    {BURSTS.map(({ x, y, far, colors }, n) => (
      <span
        key={x}
        class="cheer__burst"
        style={{ left: `${x}%`, top: `${y}%`, "--n": n }}
      >
        <i
          class="cheer__rocket"
          style={{ "--c": `var(--board-${colors[0]})` }}
        />
        {Array.from({ length: RAYS }, (_, i) => (
          <i
            key={i}
            class="cheer__ray"
            style={{
              "--turn": `${(360 / RAYS) * i}deg`,
              "--far": `${far * (i % 2 ? 0.62 : 1)}px`,
              "--c": `var(--board-${colors[i % 2]})`,
            }}
          />
        ))}
      </span>
    ))}
  </div>
);
