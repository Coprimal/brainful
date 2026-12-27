import type { ComponentChildren } from "preact";
import { useContext, useEffect, useRef, useState } from "preact/hooks";
import {
  type AcornData,
  HEIGHT,
  WIDTH,
} from "../../../core/types/acorn-sim.ts";
import { fitStage } from "../../help/fitStage";
import { Arrow, RuleRow } from "../../help/IsoDemo";
import { prefersStill } from "../../help/script";
import { StepsContext } from "../../help/steps";
import { Glove } from "../../help/TraceDemo";
import { runFrames } from "../../help/trace";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import {
  DEMO,
  FADE,
  filmOf,
  handAt,
  playTo,
  type Rule,
  rulesOf,
  TEXT,
} from "./guide-data";
import { isOver, SPEED } from "./logic";
import {
  Basket,
  BasketBack,
  Bubble,
  Fan,
  Gem,
  mark,
  Nut,
  nodesOf,
  Pin,
  paint,
  Rope,
  Scene,
} from "./Shapes.tsx";
import "../../help/help.css";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The Acorn Drop guide: a small board played by the game's own rules. The hand
// first cuts too early, plays again, then waits for the way back; below it a picture per
// rule, only for what the open level has.

/** The demo's width in px. */
const DEMO_PX = 200;

function Demo({ locale }: Pick<GuideProps, "locale">) {
  const [calm] = useState(prefersStill);
  const { replay } = useContext(StepsContext);
  const svg = useRef<SVGSVGElement>(null);
  const hand = useRef<HTMLSpanElement>(null);
  const glove = useRef<HTMLSpanElement>(null);
  const ripple = useRef<HTMLSpanElement>(null);
  const check = useRef<HTMLSpanElement>(null);
  const again = useRef<HTMLSpanElement>(null);

  // The frames write to the nodes themselves, never through a render.
  useEffect(() => {
    const board = svg.current;
    const h = hand.current;
    const gl = glove.current;
    const rp = ripple.current;
    const ok = check.current;
    const ag = again.current;
    if (!board || !h || !gl || !rp || !ok || !ag) return;
    const nodes = nodesOf(board);
    const film = filmOf();
    const off = new AbortController();
    // What is hidden for good comes back without a jump (view.css).
    board.addEventListener(
      "transitionend",
      ({ target }) => {
        if (target instanceof Element && target.matches(".acorn-fx.is-gone"))
          target.classList.add("is-away");
      },
      { signal: off.signal },
    );
    const move = (el: HTMLElement, x: number, y: number, scale = 1) => {
      const px = DEMO_PX / WIDTH;
      el.style.transform = `translate(${x * px}px, ${y * px}px) scale(${scale})`;
    };
    // The still picture: the acorn in the basket, and its way there.
    if (calm) film.board.ghost = film.board.trail;
    mark(nodes, film.board, null);
    const stop = runFrames(
      (ms) => (ms * SPEED) % (film.end + FADE),
      film.end,
      {
        still: calm,
        raf: (cb) => requestAnimationFrame(cb),
        caf: (id) => cancelAnimationFrame(id),
      },
      (at) => {
        const tick = Math.floor(at);
        if (playTo(film, tick)) mark(nodes, film.board, null);
        paint(nodes, film.board, at - tick, null, calm);
        const { x, y, press, ring, cut } = handAt(film, at);
        // It comes and goes in the same time.
        const seen = Math.min(1, at / FADE, 1 - (at - film.end) / FADE);
        move(h, x, y);
        h.style.opacity = `${seen}`;
        gl.style.transform = `scale(${1 - 0.1 * press})`;
        if (cut) move(rp, cut.x, cut.y, 0.9 + 0.8 * ring);
        rp.style.opacity = ring < 0 ? "0" : `${0.5 * (1 - ring)}`;
        ok.style.opacity = at < film.won ? "0" : `${seen}`;
        ok.classList.toggle("is-on", at >= film.won);
        ag.classList.toggle("is-on", isOver(film.board));
        board.classList.toggle("is-over", at > film.end);
      },
    );
    return () => {
      stop();
      off.abort();
    };
  }, [replay, calm]);

  return (
    <div class={`demo${calm ? " is-still" : ""}`}>
      <div class="demo-stage" ref={fitStage} aria-hidden="true" inert>
        <div class="acorng" style={{ width: `${DEMO_PX}px` }}>
          <svg
            ref={svg}
            class="acorn-scene acorng__board"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            aria-hidden="true"
          >
            <Scene d={DEMO} />
          </svg>
          <span ref={check} class="demo-check">
            <span class="demo-check__badge">
              <Icon name="check" size={22} />
            </span>
          </span>
          <span ref={again} class="demo-check acorng__again">
            <span class="demo-check__badge">
              <Icon name="reset" size={22} />
            </span>
          </span>
          <span ref={ripple} class="demo-ripple" />
          <span ref={hand} class="demo-hand">
            <span ref={glove} class="demo-tap-glove">
              <Glove />
            </span>
          </span>
        </div>
      </div>
      <p class="demo-text">{TEXT[locale]}</p>
    </div>
  );
}

const At = (props: {
  x: number;
  y: number;
  turn?: number;
  scale?: number;
  children: ComponentChildren;
}) => {
  const { x, y, turn = 0, scale = 1, children } = props;
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${scale})`}>
      {children}
    </g>
  );
};

/** The width of a rule's picture in px; none has empty room above or below. */
const RULE_PX = 80;
const PICTURES: Record<
  Rule["of"],
  { w: number; h: number; draw: ComponentChildren }
> = {
  // Flying on, its half of the rope behind it.
  ropes: {
    w: 122,
    h: 63,
    draw: (
      <>
        <Rope d="M9 9L28 21M38 27L64 43" />
        <At x={9} y={9}>
          <Pin />
        </At>
        <At x={64} y={43} turn={-58}>
          <Nut />
        </At>
        <Arrow a={{ x: 84, y: 29 }} b={{ x: 111, y: 48 }} isHop />
      </>
    ),
  },
  gems: {
    w: 126,
    h: 62,
    draw: (
      <>
        <At x={15} y={36} scale={1.15}>
          <Gem />
        </At>
        <Arrow a={{ x: 34, y: 34 }} b={{ x: 49, y: 34 }} />
        <g class="is-open">
          <At x={90} y={29}>
            <BasketBack />
            <At x={0} y={-9}>
              <Nut />
            </At>
            <Basket />
          </At>
        </g>
      </>
    ),
  },
  rings: {
    w: 118,
    h: 70,
    draw: (
      <>
        <circle class="acorn-ring" cx={50} cy={35} r={33} />
        <Rope d="M50 35L76 50" />
        <At x={50} y={35}>
          <Pin ring />
        </At>
        <At x={77} y={50} turn={-61} scale={0.8}>
          <Nut />
        </At>
      </>
    ),
  },
  bubbles: {
    w: 111,
    h: 55,
    draw: (
      <>
        <At x={42} y={27.5}>
          <Nut />
          <Bubble held />
        </At>
        <Arrow a={{ x: 84, y: 45 }} b={{ x: 84, y: 13 }} />
      </>
    ),
  },
  fans: {
    w: 118,
    h: 56,
    draw: (
      <>
        <At x={-6} y={28}>
          <Fan />
        </At>
        <At x={102} y={29} turn={-12}>
          <Nut />
        </At>
      </>
    ),
  },
};

export default function AcornGuide({ locale, data }: GuideProps) {
  return (
    <>
      <Demo locale={locale} />
      <ul class="guide-rules">
        {rulesOf(data as AcornData | undefined).map(({ of, text }) => {
          const { w, h, draw } = PICTURES[of];
          return (
            <RuleRow key={of} text={text[locale]}>
              <svg
                class="acorn-scene acorng__rule"
                viewBox={`0 0 ${w} ${h}`}
                width={RULE_PX}
                height={(RULE_PX * h) / w}
                aria-hidden="true"
              >
                {draw}
              </svg>
            </RuleRow>
          );
        })}
      </ul>
    </>
  );
}
