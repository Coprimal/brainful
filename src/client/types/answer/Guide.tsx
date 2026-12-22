import { TapDemo } from "../../help/TapDemo";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import { DEMO, RULES, TAPS, TEXT } from "./guide-data";
import { FIELD, layoutOf } from "./logic.ts";
import { Lines } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "answer" guide: a small made-up board and a copy of the pad; the hand
// types the number and checks it. Under it, the two rules, each with a line.

const PAD = 0.05;
const DEMO_LAYOUT = layoutOf(DEMO.lines);
const boxOf = (l: { w: number; h: number }) =>
  `${-PAD} ${-PAD} ${l.w + 2 * PAD} ${l.h + 2 * PAD}`;

export default function AnswerGuide({ locale }: GuideProps) {
  const n = DEMO.answer.length;
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <div class="ansg">
          <svg
            class="ansg-board"
            viewBox={boxOf(DEMO_LAYOUT)}
            aria-hidden="true"
            data-check-at
          >
            <Lines l={DEMO_LAYOUT}>
              <rect
                class="ansg-field"
                x={-FIELD / 2}
                y={-0.43}
                width={FIELD}
                height={0.86}
                rx={0.16}
              />
              <text class="ansg-digit is-empty" y={0.02}>
                ?
              </text>
              <rect
                class="ansg-typed"
                data-after="0"
                x={-0.6}
                y={-0.36}
                width={1.2}
                height={0.72}
              />
              {[...DEMO.answer].map((digit, i) => (
                <text
                  key={digit}
                  class="ansg-digit"
                  data-after={String(i)}
                  x={(i - (n - 1) / 2) * 0.36}
                  y={0.02}
                >
                  {digit}
                </text>
              ))}
            </Lines>
          </svg>
          <div class="bf-pad ansg-pad">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((k) => (
              <span key={k} class="bf-pad__key" data-tap={String(k)}>
                {k}
              </span>
            ))}
            <span class="bf-pad__key bf-pad__key--erase">
              <Icon name="erase" size={14} />
            </span>
            <span class="bf-pad__key bf-pad__key--check" data-tap="check">
              <Icon name="check" size={14} />
            </span>
          </div>
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ line, text }) => {
          const l = layoutOf([line]);
          return (
            <li key={line}>
              <span class="ansg-strip">
                <svg
                  viewBox={boxOf(l)}
                  style={{ width: `${l.w * 21}px` }}
                  aria-hidden="true"
                >
                  <Lines l={l} />
                </svg>
              </span>
              <span>{text[locale]}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
