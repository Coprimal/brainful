import type { ComponentChildren } from "preact";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import { DEMO, HEADS, RULES, type Strip, TEXT } from "./guide-data";
import {
  BLOCK_H,
  BLOCK_W,
  blockAt,
  blocksOf,
  downOf,
  EQUALS_X,
  headY,
  homeOf,
  isRight,
  numberOf,
  PLACES,
  type Play,
  placeAt,
  products,
  rowY,
  STEP_X,
  startOf,
  TARGET_X,
  take,
  totalOf,
  VALUE_X,
  W,
} from "./logic.ts";
import { Block, Frame, Place, Product, Target } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "pyramid" guide: a small level the hand plays to the end, then the
// rules. What the board shows without a word is here too: the line under
// multiplied blocks, and the framed row.

const PAD = 0.24;
const TAPS = DEMO.taps.map(String);
/** The board after each tap, by the game's own rules. */
const STATES: Play[] = [startOf(DEMO.d)];
for (const k of DEMO.taps) {
  const next = take(DEMO.d, STATES[STATES.length - 1] as Play, k);
  if (typeof next !== "string") STATES.push(next);
}
const BLOCKS = blocksOf(DEMO.d);

const At = ({
  x,
  y,
  children,
}: {
  x: number;
  y: number;
  children: ComponentChildren;
}) => <g transform={`translate(${x} ${y})`}>{children}</g>;

function Demo({ locale }: GuideProps) {
  const { d } = DEMO;
  const end = STATES[STATES.length - 1] as Play;
  const y = rowY(d, 0);
  const last = TAPS.length - 1;
  return (
    <svg
      class="pyramidg"
      viewBox={`0 ${-PAD} ${W} ${downOf(d) + PAD}`}
      aria-hidden="true"
    >
      {d.blocks.map((_, k) => (
        <At key={k} {...homeOf(k)}>
          <Place />
        </At>
      ))}
      <text class="pyramidg-head" x={TARGET_X} y={headY(d)}>
        {HEADS.target[locale]}
      </text>
      <text class="pyramidg-head" x={VALUE_X} y={headY(d)}>
        {HEADS.now[locale]}
      </text>
      <At x={TARGET_X} y={y}>
        <Target n={d.targets[0] ?? 0} />
        <g
          class={isRight(d, end, 0) ? "pyramidg-still is-right" : undefined}
          data-after={last}
        >
          <Target n={d.targets[0] ?? 0} />
        </g>
      </At>
      {[0, 1, 2].map((place) => (
        <At key={place} {...placeAt(d, { row: 0, place })}>
          <Place />
        </At>
      ))}
      <text class="pyramid-sum" x={EQUALS_X} y={y + 0.16}>
        =
      </text>
      {STATES.slice(1).map((state, i) => (
        <g
          key={i}
          class="pyramidg-still"
          data-during={i < last ? i : undefined}
          data-after={i < last ? undefined : i}
        >
          <text class="pyramid-sum" x={VALUE_X} y={y + 0.16}>
            {numberOf(totalOf(BLOCKS, state.rows[0] ?? []) ?? 0)}
          </text>
        </g>
      ))}
      {BLOCKS.map((block, k) => {
        const [from, to] = [homeOf(k), blockAt(d, end, k)];
        const tap = DEMO.taps.indexOf(k);
        return (
          <At key={k} {...from}>
            {tap >= 0 && (
              <rect
                class="pyramidg-tap"
                data-tap={k}
                x={-0.1}
                y={-0.1}
                width={0.2}
                height={0.2}
              />
            )}
            <g
              class="pyramidg-move"
              data-after={tap >= 0 ? tap : undefined}
              style={{
                "--to": `translate(${to.x - from.x}px, ${to.y - from.y}px)`,
              }}
            >
              <Block block={block} />
            </g>
          </At>
        );
      })}
    </svg>
  );
}

/** The middle of place `p` of a strip's row, after `left` room. */
const along = (p: number, left = 0) => left + PAD + BLOCK_W / 2 + p * STEP_X;

function StripRow({ strip }: { strip: Strip & { kind: "row" } }) {
  const d = { blocks: strip.blocks, targets: [] };
  const blocks = blocksOf(d);
  const y = PAD + BLOCK_H / 2;
  return (
    <svg viewBox={`0 0 5.2 ${BLOCK_H + 2 * PAD}`} aria-hidden="true">
      {strip.row.map((k, p) => {
        const block = blocks[k ?? -1];
        return (
          <At key={p} x={along(p)} y={y}>
            {block && <Block block={block} />}
          </At>
        );
      })}
      {strip.mark !== undefined && (
        <At x={along(strip.mark)} y={y}>
          <Frame places={1} />
        </At>
      )}
      {products(d, strip.row).map(([from, to]) => (
        <Product key={from} from={along(from)} to={along(to)} y={y} />
      ))}
      <text class="pyramid-sum" x={3.75} y={y + 0.16}>
        =
      </text>
      <text class="pyramid-sum" x={4.5} y={y + 0.16}>
        {numberOf(totalOf(blocks, strip.row) ?? 0)}
      </text>
    </svg>
  );
}

function StripFrame({ strip }: { strip: Strip & { kind: "frame" } }) {
  const blocks = blocksOf({ blocks: strip.blocks, targets: [] });
  const line = (r: number) => PAD + BLOCK_H / 2 + r * 1.05;
  return (
    <svg viewBox={`0 0 5 ${line(1) + BLOCK_H / 2 + PAD}`} aria-hidden="true">
      {strip.rows.map((row, r) => (
        <g key={r}>
          <At x={along(0)} y={line(r)}>
            <Target n={strip.targets[r] ?? 0} />
          </At>
          {row.map((k, p) => {
            const block = blocks[k ?? -1];
            return (
              <At key={p} x={along(p, 1.35)} y={line(r)}>
                {block ? <Block block={block} /> : <Place />}
              </At>
            );
          })}
        </g>
      ))}
      <At x={along(0, 1.35)} y={line(1)}>
        <Frame places={PLACES} />
      </At>
    </svg>
  );
}

function StripPyramid({ strip }: { strip: Strip & { kind: "pyramid" } }) {
  const blocks = blocksOf({ blocks: [...strip.blocks], targets: [] });
  const down = homeOf(blocks.length - 1).y + BLOCK_H / 2 + PAD;
  return (
    <svg
      viewBox={`${W / 2 - 2.6} ${-PAD} 5.2 ${down + PAD}`}
      aria-hidden="true"
    >
      {blocks.map((block, k) => (
        <At key={k} {...homeOf(k)}>
          {strip.used.includes(k) ? <Place /> : <Block block={block} />}
        </At>
      ))}
    </svg>
  );
}

function Picture({ strip }: { strip: Strip }) {
  if (strip.kind === "row") return <StripRow strip={strip} />;
  if (strip.kind === "frame") return <StripFrame strip={strip} />;
  return <StripPyramid strip={strip} />;
}

export default function PyramidGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <Demo locale={locale} />
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, strip }) => (
          <li key={text.en}>
            <span class="pyramidg-strip" aria-hidden="true">
              <Picture strip={strip} />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
