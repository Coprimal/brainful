import { cellsOf } from "../../../core/types/patch-sim.ts";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import { DEMO, END, RULES, STEPS, TAPS, TEXT } from "./guide-data";
import { edgePath, layoutOf, lying, pieceOf, SMALL, sizeOf } from "./logic.ts";
import { Outline, Piece, TurnSign } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "patch" guide: a small made-up shape and its tray, drawn with the
// game's own pieces. Each tap picks, turns or places a piece as the game would
// (guide-data.ts). Under it, how to turn a piece, and the goal.

const LAYOUT = layoutOf(DEMO, 4);
const PAD = 0.08;

/** Piece `k` in its slot, moved on by the taps that turn and place it. */
function Moving({ k }: { k: number }) {
  const slot = LAYOUT.slots[k] ?? { x: 0, y: 0 };
  const { turns = 0, at } = END.items[k] ?? {};
  const [w, h] = sizeOf(lying(DEMO, k, turns));
  const does = (what: string) =>
    STEPS.findIndex((s) => s.k === k && s.does === what);
  const rows = pieceOf(DEMO, k);
  const [pw, ph] = sizeOf(rows);
  const placed = does("place");
  const x = LAYOUT.left + (at?.x ?? 0) + w / 2 - slot.x;
  const y = (at?.y ?? 0) + h / 2 - slot.y;
  const picked = STEPS.flatMap((s, i) =>
    s.k === k && s.does !== "place" ? i : [],
  );
  return (
    <g transform={`translate(${slot.x} ${slot.y})`}>
      <g
        class="patchg-move"
        data-after={placed}
        style={{ "--from": "none", "--to": `translate(${x}px, ${y}px)` }}
      >
        <g
          class="patchg-move"
          data-after={placed}
          style={{ "--from": `scale(${SMALL})`, "--to": "none" }}
        >
          <g
            class="patchg-move"
            data-after={turns > 0 ? does("turn") : placed}
            style={{ "--from": "none", "--to": `rotate(${turns * 90}deg)` }}
          >
            <Piece rows={rows} k={k} />
            <g transform={`translate(${-pw / 2} ${-ph / 2})`}>
              {picked.map((i) => (
                <path
                  key={i}
                  class="patchg-picked"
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

export default function PatchGuide({ locale }: GuideProps) {
  const box = `${-PAD} ${-PAD} ${LAYOUT.across + 2 * PAD} ${LAYOUT.down + 2 * PAD}`;
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <svg class="patchg" viewBox={box} aria-hidden="true">
          <rect
            class="patchg-tray"
            y={LAYOUT.tray.y}
            width={LAYOUT.across}
            height={LAYOUT.tray.h}
            rx={0.2}
          />
          <g data-check-at transform={`translate(${LAYOUT.left} 0)`}>
            <Outline rows={DEMO.rows} />
          </g>
          {DEMO.pieces.map((p, k) => (
            <Moving key={p.join()} k={k} />
          ))}
          {/* Where the hand goes: places that stay put */}
          {LAYOUT.slots.map((s, k) => (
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
          {STEPS.map(
            (s) =>
              s.does === "place" && (
                <rect
                  key={s.id}
                  data-tap={s.id}
                  x={LAYOUT.left + s.cell[0]}
                  y={s.cell[1]}
                  width={1}
                  height={1}
                  fill="none"
                />
              ),
          )}
        </svg>
      </TapDemo>
      <ul class="guide-rules">
        <li>
          <svg class="patchg-strip" viewBox="0 0 6 3.2" aria-hidden="true">
            <g transform="translate(1.55 1.6) scale(0.8)">
              <Piece rows={pieceOf(DEMO, 1)} k={1} />
              <g transform="translate(1.5 -1) scale(1.5)">
                <TurnSign />
              </g>
            </g>
            <path
              class="patchg-arrow"
              d="M3.2 1.6H4M3.75 1.35L4 1.6L3.75 1.85"
            />
            <g transform="translate(5.1 1.6) scale(0.8)">
              <Piece rows={lying(DEMO, 1, 1)} k={1} />
            </g>
          </svg>
          <span>{RULES.turn[locale]}</span>
        </li>
        <li>
          <svg class="patchg-strip" viewBox="0 0 6 3.2" aria-hidden="true">
            <g transform="translate(1.5 0.1)">
              <Outline rows={DEMO.rows} />
              {END.items.map(({ turns, at }, k) => {
                const rows = lying(DEMO, k, turns);
                const [w, h] = sizeOf(rows);
                return (
                  <g
                    key={rows.join()}
                    transform={`translate(${(at?.x ?? 0) + w / 2} ${(at?.y ?? 0) + h / 2})`}
                  >
                    <Piece rows={rows} k={k} />
                  </g>
                );
              })}
            </g>
          </svg>
          <span>{RULES.fill[locale]}</span>
        </li>
      </ul>
    </>
  );
}
