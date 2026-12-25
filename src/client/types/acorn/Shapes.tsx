import type { ComponentChildren } from "preact";
import {
  type AcornData,
  fanAt,
  HEIGHT,
  PUFF,
  WIDTH,
} from "../../../core/types/acorn-sim.ts";
import { isWhole, lerp, opacityOf, pathOf } from "./chain.ts";
import type { Board } from "./logic.ts";
import "../../board/board.css";
import "./view.css";

// The "acorn" board's drawings, in the level's units, shared by the view and
// the guide. `Scene` makes every node once; from then on `mark` sets what an
// event changes and `paint` what moves in each frame, on the nodes themselves.

const Put = ({
  x,
  y,
  children,
}: {
  x: number;
  y: number;
  children: ComponentChildren;
}) => <g transform={`translate(${x} ${y})`}>{children}</g>;

export const Pin = ({ ring }: { ring?: boolean }) => (
  <g class={ring ? "acorn-pin is-ring" : "acorn-pin"}>
    <circle r={8} />
    <circle class="acorn-pin__hole" r={3} />
  </g>
);

export const Gem = () => (
  <g class="acorn-gem">
    <path d="M-12 -4L-7 -11H7L12 -4L0 11Z" />
    <path d="M-12 -4H12" />
  </g>
);

export const Nut = () => (
  <g class="acorn-nut">
    <path
      class="acorn-nut__body"
      d="M-12 -4C-12 9 -4 15 0 17C4 15 12 9 12 -4Z"
    />
    <path
      class="acorn-nut__cup"
      d="M-15 -3C-15 -13 -7 -15 0 -15S15 -13 15 -3Z"
    />
    <path class="acorn-nut__stem" d="M0 -14V-20" />
  </g>
);

/** Around the acorn it is a little larger and stronger. */
export const Bubble = ({ held }: { held?: boolean }) => (
  <g class={held ? "acorn-bubble is-held" : "acorn-bubble"}>
    <circle r={held ? 25 : 24} />
    <path class="acorn-bubble__shine" d="M-14 -8A17 17 0 0 1 -5 -18" />
  </g>
);

/** Standing at the left side; it blows to the right. */
export const Fan = () => (
  <g class="acorn-fan">
    <rect class="acorn-fan__lane" x={0} y={-34} width={220} height={68} />
    <g class="acorn-fan__calm">
      <path d="M54 -19H76M60 0H90M54 19H76" />
    </g>
    <g class="acorn-fan__gust">
      {[-19, 0, 19].map((y) => (
        <path key={y} d={`M54 ${y}H214`} stroke-dasharray="26 400" />
      ))}
    </g>
    <rect
      class="acorn-fan__pick"
      x={2}
      y={-32}
      width={48}
      height={64}
      rx={12}
    />
    <rect class="acorn-fan__body" x={6} y={-28} width={40} height={56} rx={8} />
    <path class="acorn-fan__slats" d="M16 -14H36M16 0H36M16 14H36" />
  </g>
);

const SIDES = "M-32 -13H32L24 26A6 6 0 0 1 18 31H-18A6 6 0 0 1 -24 26Z";
const WEAVE = "M-29 3H29M-10 -11L-7 29M10 -11L7 29";

/** What of the basket is behind the acorn. */
export const BasketBack = () => (
  <path class="acorn-basket__back" d="M-30 -14H30L27 -2H-27Z" />
);

/** And in front of it. `is-open` on a parent opens the lid. */
export const Basket = () => (
  <g class="acorn-basket">
    <path class="acorn-basket__sides" d={SIDES} />
    <path class="acorn-basket__weave" d={WEAVE} />
    <g class="acorn-basket__gold">
      <path class="acorn-basket__sides" d={SIDES} />
      <path class="acorn-basket__weave" d={WEAVE} />
    </g>
    <path class="acorn-basket__lid" d="M-34 -15H34" />
  </g>
);

/** A rope that is not on the board: its strand and the turns of its twine. */
export const Rope = ({ d }: { d: string }) => (
  <>
    <path class="acorn-rope" d={d} />
    <path class="acorn-twist" d={d} />
  </>
);

const SLOTS = Array.from({ length: 7 }, (_, slot) => slot);

/** The whole board as it is before the first tick. */
export function Scene({ d }: { d: AcornData }) {
  const [bx, by] = d.basket;
  return (
    <>
      <rect class="acorn-ground" width={WIDTH} height={HEIGHT} />
      <polyline class="acorn-ghost" data-part="ghost" />
      <g data-part="rings">
        {d.rings.map(([x, y, r]) => (
          <circle
            key={`${x} ${y}`}
            class="acorn-fx acorn-ring"
            cx={x}
            cy={y}
            r={r}
          />
        ))}
      </g>
      <g data-part="fans">
        {d.fans.map(fanAt).map(({ x, y, dir }) => (
          <g
            key={`${x} ${y}`}
            transform={`translate(${x} ${y}) scale(${dir} 1)`}
          >
            <Fan />
          </g>
        ))}
      </g>
      <g data-part="bubbles">
        {d.bubbles.map(([x, y]) => (
          <Put key={`${x} ${y}`} x={x} y={y}>
            <g class="acorn-fx">
              <Bubble />
            </g>
          </Put>
        ))}
      </g>
      <Put x={bx} y={by}>
        <BasketBack />
      </Put>
      <path class="acorn-pick" data-part="pick" />
      <g data-part="ropes">
        {/* Of each slot the whole rope or its pin's half, and the other half */}
        {SLOTS.flatMap((slot) => [
          <path key={`${slot}t`} class="acorn-rope" />,
          <path key={`${slot}b`} class="acorn-rope" />,
        ])}
      </g>
      <g data-part="twists">
        {SLOTS.flatMap((slot) => [
          <path key={`${slot}t`} class="acorn-twist" />,
          <path key={`${slot}b`} class="acorn-twist" />,
        ])}
      </g>
      {d.rings.map(([x, y]) => (
        <Put key={`${x} ${y}`} x={x} y={y}>
          <Pin ring />
        </Put>
      ))}
      {d.ropes.map(([x, y]) => (
        <Put key={`${x} ${y}`} x={x} y={y}>
          <Pin />
        </Put>
      ))}
      <g data-part="gems">
        {d.gems.map(([x, y]) => (
          <Put key={`${x} ${y}`} x={x} y={y}>
            <g class="acorn-fx is-burst">
              <Gem />
            </g>
          </Put>
        ))}
      </g>
      <g data-part="mark">
        <g class="acorn-fx acorn-mark is-gone is-away">
          <circle r={21} />
          <path d="M28 0H50M42 -7L50 0L42 7" />
        </g>
      </g>
      <g data-part="acorn">
        <g data-part="nut" class="acorn-nut-at">
          <Nut />
        </g>
        <g data-part="shell" class="acorn-fx is-burst is-gone is-away">
          <Bubble held />
        </g>
      </g>
      <g data-part="basket" transform={`translate(${bx} ${by})`}>
        <Basket />
      </g>
      <g data-part="press">
        <circle class="acorn-fx acorn-press is-gone is-away" r={18} />
      </g>
      <rect
        class="acorn-frame"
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

const PARTS = [
  "ghost",
  "pick",
  "mark",
  "acorn",
  "nut",
  "shell",
  "basket",
  "press",
] as const;
const LISTS = ["fans", "rings", "bubbles", "ropes", "twists", "gems"] as const;

export type Nodes = Record<(typeof PARTS)[number], Element> &
  Record<(typeof LISTS)[number], Element[]> & {
    /** Of each fan its short lines at rest, and the long ones of a puff. */
    calms: Element[];
    gusts: Element[];
  };

/** The nodes of a `Scene` in this svg. */
export function nodesOf(svg: Element): Nodes {
  const part = (name: string) =>
    svg.querySelector(`[data-part="${name}"]`) as Element;
  const all = (name: string) => [...svg.querySelectorAll(name)];
  return Object.fromEntries([
    ...PARTS.map((name) => [name, part(name)]),
    ...LISTS.map((name) => [name, [...part(name).children]]),
    ["calms", all(".acorn-fan__calm")],
    ["gusts", all(".acorn-fan__gust")],
  ]);
}

/** Sets an attribute only when it is another one. */
function put(node: Element, name: string, value: string): void {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

const placed = (x: number, y: number) =>
  `translate(${x.toFixed(2)} ${y.toFixed(2)})`;

/**
 * Shows or hides an `acorn-fx` node. Once it is hidden the view adds
 * `is-away`, from which it comes back without a jump.
 */
function show(node: Element, on: boolean): void {
  const fx = node.matches(".acorn-fx") ? node : node.querySelector(".acorn-fx");
  fx?.classList.toggle("is-gone", !on);
  if (on) fx?.classList.remove("is-away");
}

/** The arrow points the way of the movement, on the side that has room for it. */
function arrowOf(x: number, y: number, dx: number, dy: number): string {
  const far = Math.hypot(dx, dy) || 1;
  const [tx, ty] = [x + (dx / far) * 54, y + (dy / far) * 54];
  const isOut = tx < 0 || tx > WIDTH || ty < 0 || ty > HEIGHT;
  const turn = `rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1)})`;
  return isOut ? `${turn} translate(-78 0)` : turn;
}

/** After an event. `chosen`: the action the keys are on. */
export function mark(n: Nodes, b: Board, chosen: string | null): void {
  const { state } = b.play;
  const on = b.phase === "play";
  n.rings.forEach((node, i) => {
    show(node, state.rings[i]);
  });
  n.bubbles.forEach((node, i) => {
    show(node, state.bubbles[i]);
  });
  n.gems.forEach((node, i) => {
    show(node, state.gems[i]);
  });
  n.basket.classList.toggle("is-open", !state.gems.includes(true));
  show(n.shell, on && state.held);
  n.acorn.classList.toggle("is-lost", b.phase === "lost");

  const hinted = b.mark?.action;
  n.bubbles.forEach((node, i) => {
    node.classList.toggle("is-hinted", b.mark?.bubble === i);
  });
  n.ropes.forEach((node, i) => {
    const isIt = i % 2 === 0 && hinted === `c${i / 2}`;
    node.classList.toggle("is-hinted", isIt);
    n.twists[i]?.classList.toggle("is-hinted", isIt);
  });
  n.fans.forEach((node, i) => {
    node.classList.toggle("is-hinted", hinted === `f${i}`);
    node.classList.toggle("is-chosen", on && chosen === `f${i}`);
  });
  n.shell.classList.toggle("is-hinted", hinted === "p");
  n.shell.classList.toggle("is-chosen", on && chosen === "p");
  const at = b.mark?.at;
  show(n.mark, !!at);
  if (at) {
    put(n.mark, "transform", placed(at.x, at.y));
    const arrow = n.mark.querySelector("path") as Element;
    put(arrow, "transform", arrowOf(at.x, at.y, at.dx, at.dy));
  }
  put(n.ghost, "points", b.ghost.map((p) => p.join()).join(" "));
}

/** One frame, a share `k` of the way from the last tick but one to the last. */
export function paint(
  n: Nodes,
  b: Board,
  k: number,
  chosen: string | null,
  lessMotion: boolean,
): void {
  const { acorn: c, chains, play, press } = b;
  const { state } = play;
  const x = lerp(c.ox, c.x, k);
  const y = lerp(c.oy, c.y, k);
  put(n.acorn, "transform", placed(x, y));
  const turned = (lerp(c.oa, c.a, k) * 180) / Math.PI;
  put(n.nut, "transform", `rotate(${turned.toFixed(2)})`);

  // The bubble gets longer with its speed and wobbles; at rest it is round.
  if (state.held) {
    const speed = Math.min(1, Math.hypot(c.x - c.ox, c.y - c.oy));
    const long = lessMotion
      ? 1
      : 1 + speed * (0.02 + Math.sin((b.clock + k) / 37) * 0.018);
    const scale = `scale(${(1 / long).toFixed(3)} ${long.toFixed(3)})`;
    put(n.shell.firstElementChild as Element, "transform", scale);
  }

  const drawn = new Set<number>();
  let picked = "";
  for (const one of chains) {
    const at = one.slot * 2 + (one.top ? 0 : 1);
    const d = pathOf(one, k, x, y);
    drawn.add(at);
    for (const node of [n.ropes[at], n.twists[at]]) {
      put(node, "d", d);
      put(node, "opacity", opacityOf(one).toFixed(2));
    }
    if (b.phase === "play" && isWhole(one) && chosen === `c${one.slot}`)
      picked = d;
  }
  n.ropes.forEach((node, i) => {
    if (drawn.has(i)) return;
    put(node, "d", "");
    put(n.twists[i], "d", "");
  });
  put(n.pick, "d", picked);

  n.gusts.forEach((gust, i) => {
    const left = state.fan === i ? Math.max(0, state.blow - k) : 0;
    const on = PUFF - left;
    const force = Math.max(0, Math.min(1, on / 12, left / 20));
    put(n.calms[i], "opacity", (1 - force).toFixed(2));
    put(gust, "opacity", force.toFixed(2));
    if (force === 0) return;
    [...gust.children].forEach((line, j) => {
      const along = (on * 3.8 + j * 50) % 170;
      put(line, "stroke-dashoffset", (-along).toFixed(1));
      put(line, "opacity", (1 - along / 200).toFixed(2));
    });
  });

  show(n.press, press.left > 0);
  if (press.left > 0) put(n.press, "transform", placed(press.x, press.y));
}
