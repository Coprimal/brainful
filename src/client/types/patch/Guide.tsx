import { Outline, Piece, TurnSign } from "../../board/Pieces.tsx";
import { lying, pieceOf, sizeOf } from "../../board/pieces.ts";
import { PiecesDemo } from "../../help/PiecesDemo";
import type { GuideProps } from "../registry";
import { DEMO, END, RULES, STEPS, TAPS, TEXT } from "./guide-data";

export { KEYS as keys } from "./guide-data";

// The "patch" guide: a small made-up shape and its tray (PiecesDemo). Under
// it, how to turn a piece, and the goal.

export default function PatchGuide({ locale }: GuideProps) {
  return (
    <>
      <PiecesDemo
        d={DEMO}
        steps={STEPS}
        end={END}
        taps={TAPS}
        locale={locale}
        text={TEXT}
      />
      <ul class="guide-rules">
        <li>
          <svg
            class="pieces-demo__strip"
            viewBox="0 0.35 6 2.5"
            aria-hidden="true"
          >
            <g transform="translate(1.55 1.6) scale(0.8)">
              <Piece rows={pieceOf(DEMO, 1)} k={1} />
              <g transform="translate(1.5 -1) scale(1.5)">
                <TurnSign />
              </g>
            </g>
            <path
              class="pieces-demo__arrow"
              d="M3.2 1.6H4M3.75 1.35L4 1.6L3.75 1.85"
            />
            <g transform="translate(5.1 1.6) scale(0.8)">
              <Piece rows={lying(DEMO, 1, 1)} k={1} />
            </g>
          </svg>
          <span>{RULES.turn[locale]}</span>
        </li>
        <li>
          <svg
            class="pieces-demo__strip"
            viewBox="0 0 6 3.2"
            aria-hidden="true"
          >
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
