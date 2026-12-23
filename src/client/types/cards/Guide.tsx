import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import { DEMO, ROW, RULES, type Strip, TEXT } from "./guide-data";
import { Cross, Face, Mark } from "./Shapes.tsx";
import { placeName, sentence } from "./words.ts";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "cards" guide: a small level the hand plays to the end, then the rules:
// how the cards line up, one line per kind of rule, the colors, and the taps.

const TAPS = DEMO.taps.map(String);
const COLORS = ["r", "y", "b"] as const;

function Demo({ locale }: GuideProps) {
  const { d, taps } = DEMO;
  return (
    <div class="cardsg">
      {/* Room beside the rules: the check hides no card there */}
      <span class="cardsg__check" data-check-at />
      <ul class="cardsg__rules">
        {d.rules.map((rule, i) => (
          <li key={i}>{sentence(rule, locale)}</li>
        ))}
      </ul>
      <div class="cardsg__row">
        {d.cards.map((card, i) => {
          const at = taps.indexOf(i + 1);
          return (
            <span
              key={i}
              class="cardsg__card"
              data-tap={at >= 0 ? i + 1 : undefined}
            >
              {at >= 0 && <span class="cardsg__lit" data-after={at} />}
              <Face n={i + 1} card={card} />
            </span>
          );
        })}
      </div>
      <div class="cardsg__row">
        {taps.map((n, i) => {
          const card = d.cards[n - 1];
          return (
            <span key={n} class="cardsg__slot">
              <span class="cardsg__place">
                <span class="cardsg__put" data-after={i}>
                  {card && <Face n={n} card={card} />}
                </span>
              </span>
              <span class="cardsg__nth">{placeName(i + 1, locale)}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Picture({ strip }: { strip: Strip }) {
  if (strip.kind === "colors")
    return (
      <>
        {COLORS.map((c) => (
          <Mark key={c} c={c} s="s" />
        ))}
      </>
    );
  if (strip.kind === "taps")
    return (
      <>
        {["is-lit", "is-out", ""].map((cls) => (
          <span key={cls} class={`cardsg-mini ${cls}`}>
            <Mark c="r" s="o" />
            {cls === "is-out" && <Cross />}
          </span>
        ))}
      </>
    );
  return (
    <>
      {ROW.map(({ n, card }, i) => (
        <span
          key={n}
          class={
            strip.lit.includes(i + 1) ? "cardsg-mini is-lit" : "cardsg-mini"
          }
        >
          <Face n={n} card={card} />
        </span>
      ))}
    </>
  );
}

export default function CardsGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <Demo locale={locale} />
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, strip }) => (
          <li key={text.en}>
            <span class="cardsg-strip" aria-hidden="true">
              <Picture strip={strip} />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
