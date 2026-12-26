import { useId } from "preact/hooks";
import { count } from "../../../core/types/pin-sim.ts";
import { Gem, Nut } from "../../board/nut.tsx";
import {
  type Board,
  DROPS,
  hopOf,
  newBoard,
  type PinData,
  puffAt,
  type Solid,
} from "./logic.ts";
import { FLOOR, HEIGHT, type Kind, pathOf, RING, WIDTH } from "./places.ts";
import "../../board/board.css";
import "./view.css";

// The "pin" board's drawings, in its own units, shared by the view and the
// guide. `Scene` makes every node once; from then on `mark` sets what a pull
// or a key changes and `paint` what moves in each frame, on the nodes
// themselves. All of them need a parent with the class `pin-scene`.

/** From its point at the left to its ring at the right, around 0 0. */
export const Pin = () => (
  <>
    <path class="pin-pick" d={`M-15 0H${RING}`} />
    <path class="pin-rod" d="M-15 0H19" />
    <circle class="pin-ring" cx={RING} r={7} />
  </>
);

export const Fire = () => (
  <g class="pin-fire">
    <path class="pin-fire__logs" d="M-11 9H11M-9 5L9 11M9 5L-9 11" />
    <path
      class="pin-fire__flame"
      d="M0 -18C5 -11 11 -7 10 1C9.500 7 5 9 0 9S-9.500 7 -10 1C-10.500 -4 -6 -5 -5 -10C-3 -9 -1 -13 0 -18Z"
    />
    <path
      class="pin-fire__core"
      d="M0 -7C3 -3 5.500 0 5 4C4.500 7 2.500 8 0 8S-4.500 7 -5 4C-5 1 -2 -2 0 -7Z"
    />
  </g>
);

/** Water where none falls: in the pictures of the guide. */
export const Drop = () => (
  <path
    class="pin-drop"
    d="M0 -14C4 -7 9 -2 9 4A9 9 0 0 1 -9 4C-9 -2 -4 -7 0 -14Z"
  />
);

/** The acorn and a gem in the size they have here. */
export const Acorn = () => (
  <g transform="scale(.86)">
    <Nut />
  </g>
);
export const Stone = () => (
  <g transform="scale(.9)">
    <Gem />
  </g>
);

/** What of the basket is behind the things in it. */
export const BasketBack = () => (
  <path class="pin-basket__back" d="M-30 -16H30L25 14H-25Z" />
);

/** And in front of them. */
export const Basket = () => (
  <g class="pin-basket">
    <path class="pin-basket__sides" d="M-31 -8H31L26 14H-26Z" />
    <path class="pin-basket__weave" d="M-12 -8L-10 14M12 -8L10 14M-28 3H28" />
    <path class="pin-basket__rim" d="M-34 -9H34" />
  </g>
);

const DRAWN: Record<Kind, () => preact.JSX.Element> = {
  a: Acorn,
  g: Stone,
  f: Fire,
};

/** The most clouds that are seen at a time. */
const PUFFS = 48;
const range = (length: number) => Array.from({ length }, (_, i) => i);

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const solidAt = (s: Solid, k: number) => {
  const x = lerp(s.ox, s.x, k);
  const y = lerp(s.oy, s.y, k) - hopOf(s, k);
  const turn = lerp(s.oa, s.a, k);
  return `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn.toFixed(1)})`;
};
const raised = (h: number) => `translate(0 ${(-h).toFixed(2)})`;

/** The whole board at the start. */
export function Scene({ d }: { d: PinData }) {
  // The board and the guide are on the page together.
  const id = useId();
  const { places, solids, pools } = newBoard(d);
  const { rooms, tubes, rods, pit, basket } = places;
  const [x, y] = basket;
  const caves = (
    <>
      <g class="pin-tubes">
        {tubes.map((tube) => (
          <path key={tube.join()} d={pathOf(tube)} />
        ))}
      </g>
      {[...rooms.map((r) => r.path), pit].map((path) => (
        <path key={path} d={path} />
      ))}
    </>
  );
  return (
    <>
      <defs>
        {rooms.map(({ path }, i) => (
          <clipPath key={path} id={`${id}-${i}`}>
            <path d={path} />
          </clipPath>
        ))}
        {/* Drops that touch run together */}
        <filter id={`${id}-drops`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={2.6} />
          <feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 16 -6" />
        </filter>
      </defs>
      <rect class="pin-soil" width={WIDTH} height={HEIGHT} />
      <g class="pin-edge">{caves}</g>
      <g class="pin-cave">{caves}</g>
      <g data-part="pools">
        {rooms.map((r, i) => (
          <g key={r.path} clip-path={`url(#${id}-${i})`}>
            <path
              class="pin-pool"
              d={`M${r.x - 60} ${r.y + FLOOR + 1}q15 -3 30 0t30 0t30 0t30 0v60h-120Z`}
              transform={raised(pools[i].h)}
              opacity={pools[i].h > 0 ? 1 : 0}
            />
          </g>
        ))}
      </g>
      <g class="pin-drops" data-part="drops" filter={`url(#${id}-drops)`}>
        {range(DROPS * count(d.things.join(""), "w")).map((i) => (
          <circle key={i} r={0} />
        ))}
      </g>
      <g transform={`translate(${x} ${y})`}>
        <BasketBack />
      </g>
      <g data-part="solids">
        {solids.map((s, i) => {
          const Drawn = DRAWN[s.kind];
          return (
            <g key={i} transform={solidAt(s, 1)}>
              <Drawn />
            </g>
          );
        })}
      </g>
      <g transform={`translate(${x} ${y})`}>
        <Basket />
      </g>
      <g data-part="puffs">
        {range(PUFFS).map((i) => (
          <circle key={i} r={0} />
        ))}
      </g>
      <g data-part="pins">
        {rods.map((rod, i) => (
          <g
            key={i}
            class="pin-one"
            style={{ "--x": `${rod.out[0]}px`, "--y": `${rod.out[1]}px` }}
          >
            <g transform={`translate(${rod.x} ${rod.y}) rotate(${rod.turn})`}>
              <Pin />
            </g>
          </g>
        ))}
      </g>
      <circle class="pin-press" data-part="press" r={18} />
      <rect
        class="pin-frame"
        x={0.7}
        y={0.7}
        width={WIDTH - 1.4}
        height={HEIGHT - 1.4}
        rx={11.3}
      />
    </>
  );
}

// ---- What changes on it. ----

const LISTS = ["pools", "drops", "solids", "puffs", "pins"] as const;
export type Nodes = Record<(typeof LISTS)[number], Element[]> & {
  press: Element;
};

/** The nodes of a `Scene` in this svg. */
export function nodesOf(svg: Element): Nodes {
  const part = (name: string) =>
    svg.querySelector(`[data-part="${name}"]`) as Element;
  const lists = LISTS.map((name) => [name, [...part(name).children]]);
  return { ...Object.fromEntries(lists), press: part("press") };
}

/** Sets an attribute only when it is another one. */
function put(node: Element, name: string, value: string): void {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

/** After a pull, a hint or a key. `chosen`: the pin that the keys are on,
 * `over`: the one under the mouse. */
export function mark(
  n: Nodes,
  { state, hint }: Board,
  chosen: number | null = null,
  over: number | null = null,
): void {
  n.pins.forEach((node, i) => {
    node.classList.toggle("is-out", !state.pins[i]);
    node.classList.toggle("is-hinted", hint === i);
    node.classList.toggle("is-chosen", chosen === i && state.out === "play");
    node.classList.toggle("is-over", over === i);
  });
}

/** One frame, a share `k` of the way from the last tick but one to the last. */
export function paint(n: Nodes, b: Board, k: number): void {
  b.solids.forEach((s, i) => {
    const node = n.solids[i];
    put(node, "transform", solidAt(s, k));
    put(node, "opacity", s.seen.toFixed(2));
    node.classList.toggle("is-burnt", s.isBurnt);
  });
  b.pools.forEach((p, i) => {
    const node = n.pools[i].firstElementChild as Element;
    const h = lerp(p.oh, p.h, k);
    put(node, "transform", raised(h));
    put(node, "opacity", h < 1 ? "0" : "1");
  });
  n.drops.forEach((node, i) => {
    const drop = b.drops[i];
    const isSeen = !!drop?.isSeen;
    put(node, "r", isSeen ? drop.r.toFixed(1) : "0");
    if (!isSeen) return;
    put(node, "cx", lerp(drop.ox, drop.x, k).toFixed(1));
    put(node, "cy", lerp(drop.oy, drop.y, k).toFixed(1));
  });
  n.puffs.forEach((node, i) => {
    const puff = b.puffs[i];
    const at = puff && puffAt(puff, k);
    put(node, "r", at ? at.r.toFixed(1) : "0");
    if (!at) return;
    put(node, "class", `pin-puff is-${puff.look}`);
    put(node, "cx", at.x.toFixed(1));
    put(node, "cy", at.y.toFixed(1));
    put(node, "opacity", at.opacity.toFixed(2));
  });
  n.press.classList.toggle("is-on", b.press.left > 0);
  if (b.press.left > 0)
    put(n.press, "transform", `translate(${b.press.x} ${b.press.y})`);
}
