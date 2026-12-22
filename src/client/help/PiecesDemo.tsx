import type { ComponentChildren } from "preact";
import { cellsOf, type PieceSet } from "../../core/pieces.ts";
import { Outline, Piece } from "../board/Pieces.tsx";
import {
  edgePath,
  type Layout,
  layoutOf,
  lying,
  type Play,
  pieceOf,
  SMALL,
  sizeOf,
} from "../board/pieces.ts";
import type { Locale } from "../i18n";
import type { DemoTap } from "./pieces-demo.ts";
import type { DemoText } from "./script";
import { TapDemo } from "./TapDemo";
import type { Band } from "./tap";
import "./pieces-demo.css";

// A guide's demo of laying pieces: a small board and its tray, drawn with the
// game's own pieces. Each tap picks, turns or places a piece as the game would
// (pieces-demo.ts).

const PAD = 0.08;

type Scene = {
  d: PieceSet;
  steps: readonly DemoTap[];
  /** The board once every tap is made (`demoEnd`). */
  end: Play;
};

/** Piece `k` in its slot, moved on by the taps that turn and place it. */
function Moving({
  d,
  steps,
  end,
  layout,
  k,
}: Scene & { layout: Layout; k: number }) {
  const slot = layout.slots[k] ?? { x: 0, y: 0 };
  const { turns = 0, at } = end.items[k] ?? {};
  const [w, h] = sizeOf(lying(d, k, turns));
  const does = (what: string) =>
    steps.findIndex((s) => s.k === k && s.does === what);
  const rows = pieceOf(d, k);
  const [pw, ph] = sizeOf(rows);
  const placed = does("place");
  const x = layout.left + (at?.x ?? 0) + w / 2 - slot.x;
  const y = (at?.y ?? 0) + h / 2 - slot.y;
  const picked = steps.flatMap((s, i) =>
    s.k === k && s.does !== "place" ? i : [],
  );
  return (
    <g transform={`translate(${slot.x} ${slot.y})`}>
      <g
        class="pieces-demo__move"
        data-after={placed}
        style={{ "--from": "none", "--to": `translate(${x}px, ${y}px)` }}
      >
        <g
          class="pieces-demo__move"
          data-after={placed}
          style={{ "--from": `scale(${SMALL})`, "--to": "none" }}
        >
          <g
            class="pieces-demo__move"
            data-after={turns > 0 ? does("turn") : placed}
            style={{ "--from": "none", "--to": `rotate(${turns * 90}deg)` }}
          >
            <Piece rows={rows} k={k} />
            <g transform={`translate(${-pw / 2} ${-ph / 2})`}>
              {picked.map((i) => (
                <path
                  key={i}
                  class="pieces-demo__picked"
                  data-during={i}
                  d={edgePath(cellsOf(rows), 0.045, 0.13)}
                />
              ))}
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}

export function PiecesDemo({
  d,
  steps,
  end,
  taps,
  bands,
  locale,
  text,
  checkAt = "board",
  children,
}: Scene & {
  /** The steps' ids, and the bands: stable references (see TapDemo). */
  taps: readonly string[];
  bands?: readonly Band[];
  locale: Locale;
  text: DemoText;
  /** Where the check pops in at the end. */
  checkAt?: "board" | "tray";
  /** Drawn over the pieces, in board cells. */
  children?: ComponentChildren;
}) {
  const layout = layoutOf(d, 4);
  const box = `${-PAD} ${-PAD} ${layout.across + 2 * PAD} ${layout.down + 2 * PAD}`;
  return (
    <TapDemo locale={locale} text={text} taps={taps} bands={bands}>
      <svg class="pieces-demo" viewBox={box} aria-hidden="true">
        <rect
          class="pieces-demo__tray"
          data-check-at={checkAt === "tray" ? "" : undefined}
          y={layout.tray.y}
          width={layout.across}
          height={layout.tray.h}
          rx={0.2}
        />
        <g
          data-check-at={checkAt === "board" ? "" : undefined}
          transform={`translate(${layout.left} 0)`}
        >
          <Outline rows={d.rows} />
        </g>
        {d.pieces.map((p, k) => (
          <Moving
            key={p.join()}
            d={d}
            steps={steps}
            end={end}
            layout={layout}
            k={k}
          />
        ))}
        {children && (
          <g transform={`translate(${layout.left} 0)`}>{children}</g>
        )}
        {/* Where the hand goes: places that stay put */}
        {layout.slots.map((s, k) => (
          <rect
            key={s.x}
            data-tap={`p${k}`}
            x={s.x - 0.5}
            y={s.y - 0.5}
            width={1}
            height={1}
            fill="none"
          />
        ))}
        {steps.map(
          (s) =>
            s.does === "place" && (
              <rect
                key={s.id}
                data-tap={s.id}
                x={layout.left + s.cell[0]}
                y={s.cell[1]}
                width={1}
                height={1}
                fill="none"
              />
            ),
        )}
      </svg>
    </TapDemo>
  );
}
