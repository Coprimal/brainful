import type { ComponentChildren } from "preact";
import { useContext, useEffect, useRef, useState } from "preact/hooks";
import type { PinData } from "../../../core/types/pin-sim.ts";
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
import { isOver, newBoard, TICK } from "./logic";
import { HEIGHT, pathOf, WIDTH } from "./places";
import {
  Acorn,
  Basket,
  BasketBack,
  Drop,
  Fire,
  mark,
  nodesOf,
  Pin,
  paint,
  Scene,
  Stone,
} from "./Shapes.tsx";
import "../../help/help.css";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The Pull the Pin guide: a small board played by the game's own rules. The
// hand first burns the acorn, plays again, then pulls in the right order; below
// it a picture per rule, only for what the open level has.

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
    const move = (el: HTMLElement, x: number, y: number, scale = 1) => {
      const px = DEMO_PX / WIDTH;
      el.style.transform = `translate(${x * px}px, ${y * px}px) scale(${scale})`;
    };
    mark(nodes, film.board);
    return runFrames(
      (ms) => (ms / TICK) % (film.end + FADE),
      film.end,
      {
        still: calm,
        raf: (cb) => requestAnimationFrame(cb),
        caf: (id) => cancelAnimationFrame(id),
      },
      (at) => {
        const tick = Math.floor(at);
        if (playTo(film, tick)) mark(nodes, film.board);
        paint(nodes, film.board, at - tick);
        const { x, y, down, ripple, on } = handAt(film, at);
        // It comes and goes in the same time.
        const seen = Math.min(1, at / FADE, 1 - (at - film.end) / FADE);
        move(h, x, y);
        h.style.opacity = `${seen}`;
        gl.style.transform = `scale(${1 - 0.1 * down})`;
        if (on) move(rp, on.x, on.y, 0.9 + 0.8 * ripple);
        rp.style.opacity = ripple < 0 ? "0" : `${0.5 * (1 - ripple)}`;
        const isLost = isOver(film.board);
        const isWon = film.board.isEnded && !isLost;
        ok.style.opacity = isWon ? `${seen}` : "0";
        ok.classList.toggle("is-on", isWon);
        ag.classList.toggle("is-on", isLost);
        board.classList.toggle("is-fading", at > film.end);
      },
    );
  }, [replay, calm]);

  return (
    <div class={`demo${calm ? " is-still" : ""}`}>
      <div class="demo-stage" ref={fitStage} aria-hidden="true" inert>
        <div class="ping" style={{ width: `${DEMO_PX}px` }}>
          <svg
            ref={svg}
            class="pin-scene ping__board"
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
          <span ref={again} class="demo-check ping__again">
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

/** A room of the board with these pins, and its ways out. */
function Room({ pins }: { pins: string }) {
  const { rooms, tubes } = newBoard({
    things: ["...", "...", "..."],
    pins: [pins, "...", "..."],
    basket: 1,
  }).places;
  const cave = (
    <>
      <g class="pin-tubes">
        {tubes.map((tube) => (
          <path key={tube.join()} d={pathOf(tube)} />
        ))}
      </g>
      <path d={rooms[0].path} />
    </>
  );
  return (
    <>
      <rect class="pin-soil" width={WIDTH} height={HEIGHT} />
      <g class="pin-edge">{cave}</g>
      <g class="pin-cave">{cave}</g>
    </>
  );
}

/** The width of a rule's picture in px. */
const RULE_PX = 80;
/** `isRoom`: a piece of the board, cut off at the edges. */
const PICTURES: Record<
  Rule["of"],
  { box: string; isRoom?: boolean; draw: ComponentChildren }
> = {
  pull: {
    box: "129 8 126 80",
    isRoom: true,
    draw: (
      <>
        <Room pins=".d." />
        <At x={180} y={40}>
          <Acorn />
        </At>
        <At x={216} y={75}>
          <Pin />
        </At>
        <Arrow a={{ x: 180, y: 60 }} b={{ x: 180, y: 84 }} />
      </>
    ),
  },
  water: {
    box: "0 0 104 34",
    draw: (
      <>
        <At x={15} y={18}>
          <Drop />
        </At>
        <Arrow a={{ x: 36, y: 17 }} b={{ x: 64, y: 17 }} />
        <At x={89} y={19}>
          <Fire />
        </At>
      </>
    ),
  },
  fire: {
    box: "0 -7 126 46",
    draw: (
      <>
        <At x={13} y={24}>
          <Fire />
        </At>
        <g class="is-burnt">
          <At x={36} y={22}>
            <Acorn />
          </At>
        </g>
        <At x={90} y={24}>
          <BasketBack />
          <At x={0} y={-12}>
            <Fire />
          </At>
          <Basket />
        </At>
      </>
    ),
  },
  gems: {
    box: "0 -1 126 46",
    draw: (
      <>
        <At x={13} y={24} scale={1.15}>
          <Stone />
        </At>
        <Arrow a={{ x: 32, y: 24 }} b={{ x: 48, y: 24 }} />
        <At x={90} y={28}>
          <BasketBack />
          <At x={0} y={-10}>
            <Acorn />
          </At>
          <Basket />
        </At>
      </>
    ),
  },
  both: {
    box: "134 1 150 94",
    isRoom: true,
    draw: (
      <>
        <Room pins=".R." />
        <At x={171} y={75} turn={180}>
          <Pin />
        </At>
        <At x={231} y={36} turn={-68}>
          <Pin />
        </At>
        <At x={209} y={38}>
          <Acorn />
        </At>
        <Arrow a={{ x: 211, y: 60 }} b={{ x: 211, y: 88 }} />
      </>
    ),
  },
};

export default function PinGuide({ locale, data }: GuideProps) {
  return (
    <>
      <Demo locale={locale} />
      <ul class="guide-rules">
        {rulesOf(data as PinData | undefined).map(({ of, text }) => {
          const { box, isRoom, draw } = PICTURES[of];
          return (
            <RuleRow key={of} text={text[locale]}>
              <svg
                class={`pin-scene${isRoom ? " ping__room" : ""}`}
                viewBox={box}
                width={RULE_PX}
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
