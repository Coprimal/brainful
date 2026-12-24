import { useEffect, useState } from "preact/hooks";
import { LOW, type Outcome, rangeOf, SCALE } from "../../core/iq.ts";
import { useLocale, useT } from "../i18n";
import { lessMotion } from "../store/prefs.ts";
import { clientType } from "../types/registry";
import type { Done, Result } from "./state.ts";
import "../level/shell.css";
import "./iq.css";
import "./strings";

const COUNT_MS = 600;

/** The score; `counts`: it runs up to it once. Read out as it is, at once. */
function Score({ value, counts }: { value: number; counts: boolean }) {
  const [shown, setShown] = useState(() =>
    counts && !lessMotion() ? LOW : value,
  );
  useEffect(() => {
    if (shown === value) return;
    const start = performance.now();
    let id = requestAnimationFrame(function frame(now) {
      const left = 1 - Math.min(1, Math.max(0, now - start) / COUNT_MS);
      setShown(Math.round(value - (value - LOW) * left ** 3));
      if (left > 0) id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <p class="iq-result__score">
      {/* Unseen, but read out, and as wide as the number that ends up here */}
      <span class="iq-result__final">{value}</span>
      <span class="iq-result__shown" aria-hidden="true">
        {shown}
      </span>
    </p>
  );
}

/** An outcome without its color: that many of three filled, or a dash. */
const Pips = ({ outcome }: { outcome: Outcome }) => (
  <span class="iq-pips" aria-hidden="true">
    {outcome === 0 ? (
      <span class="iq-pips__none" />
    ) : (
      [1, 2, 3].map((k) => (
        <span
          key={k}
          class="iq-pips__pip"
          data-on={k <= outcome || undefined}
        />
      ))
    )}
  </span>
);

/** Puzzle `n`; without `done` the test ended before it was started. */
function Mark({ n, done }: { n: number; done: Done | undefined }) {
  const t = useT();
  const locale = useLocale();
  const client = done && clientType(done.type);
  const Art = client?.art;
  const text = done
    ? t("iq.mark", {
        n: String(n),
        type: client?.name[locale] ?? done.type,
        outcome: t(`iq.outcome.${done.outcome}`),
      })
    : t("iq.markLeft", { n: String(n) });
  return (
    <li class="iq-mark" data-tip={text}>
      <span class="iq-mark__art" data-missed={!done?.outcome || undefined}>
        {Art && <Art size={40} />}
      </span>
      <Pips outcome={done?.outcome ?? 0} />
      <span class="sr-only">{text}</span>
    </li>
  );
}

/** What a score is not, and that 100 is not settled yet. */
export function ScoreNotes() {
  const t = useT();
  return (
    <div class="iq-notes">
      <p>{t("iq.notClinical")}</p>
      {SCALE.provisional && <p>{t("iq.provisional")}</p>}
    </div>
  );
}

/**
 * The result of a test. `fresh`: it was just reached, so it is the page's own
 * heading and counts up; else the page around it has the notes on the score.
 */
export function ResultCard({
  result,
  news,
  fresh = false,
}: {
  result: Result;
  /** What became of an answer of its that was kept over a reload. */
  news?: string;
  fresh?: boolean;
}) {
  const t = useT();
  const { score, margin, size, done, trend } = result;
  const [low, high] = rangeOf(score, margin);
  const Title = fresh ? "h1" : "h2";
  const isLeft = done.length < size;
  const outcomes = ([3, 2, 1, 0] as const).filter(
    (o) => (o === 0 && isLeft) || done.some((d) => d.outcome === o),
  );
  return (
    <section class="card iq-result">
      <Title class="section-title">
        {t(fresh ? "iq.result" : "iq.lastResult")}
      </Title>
      {news && <p class="iq-result__note">{news}</p>}
      {/* Keyed: a load may bring a newer result to a page that shows an old one */}
      <Score key={score} value={score} counts={fresh} />
      <p class="iq-result__range">
        {t("iq.range", { low: String(low), high: String(high) })}
      </p>
      {trend?.clear && (
        <p>
          {t(trend.change > 0 ? "iq.trendUp" : "iq.trendDown", {
            n: String(Math.abs(trend.change)),
          })}
        </p>
      )}
      {isLeft && <p class="iq-result__note">{t("iq.wasLeft")}</p>}
      <ol class="iq-marks" aria-label={t("iq.marks", { size: String(size) })}>
        {Array.from({ length: size }, (_, i) => (
          <Mark key={i} n={i + 1} done={done[i]} />
        ))}
      </ol>
      {/* The marks' tooltips need a mouse; screen readers hear each outcome */}
      <ul class="iq-legend" aria-hidden="true">
        {outcomes.map((o) => (
          <li key={o}>
            <Pips outcome={o} />
            {t(`iq.outcome.${o}`)}
          </li>
        ))}
      </ul>
      {fresh && <ScoreNotes />}
    </section>
  );
}
