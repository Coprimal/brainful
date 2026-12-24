import { useEffect, useState } from "preact/hooks";
import { type Outcome, rangeOf, SIZE } from "../../core/iq.ts";
import { useLocale, useT } from "../i18n";
import { lessMotion } from "../store/prefs.ts";
import { clientType } from "../types/registry";
import { Button } from "../ui/Button";
import { Brain } from "./Brain";
import { ShareResult } from "./ShareResult";
import type { Done, Result } from "./state.ts";
import "../level/shell.css";
import "./iq.css";
import "./strings";

/**
 * The empty brain is seen first; then it fills, as the number counts up. The
 * delays under `[data-fresh]` in iq.css go by both.
 */
const WAIT_MS = 350;
const FILL_MS = 1600;

/** The brain and the score; `fills`: both go up from 0 once, together. */
function Score({ value, fills }: { value: number; fills: boolean }) {
  const t = useT();
  /** How far it is, 0 to 1. */
  const [done, setDone] = useState(() => (fills && !lessMotion() ? 0 : 1));
  useEffect(() => {
    if (done === 1) return;
    const start = performance.now() + WAIT_MS;
    let id = requestAnimationFrame(function frame(now) {
      const part = Math.min(1, Math.max(0, (now - start) / FILL_MS));
      setDone(part);
      if (part < 1) id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const level = value * (1 - (1 - done) ** 3);
  return (
    <>
      <Brain level={level} flow={1.5 * (1 - (1 - done) ** 2)} />
      <p class="iq-result__score">
        {/* Unseen, but read out, and as wide as the number that ends up here */}
        <span class="iq-result__final">{value}%</span>
        <span class="iq-result__shown" aria-hidden="true">
          {Math.round(level)}%
        </span>
      </p>
      <p class="iq-result__of">{t("iq.brainPower")}</p>
    </>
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
    <li class="iq-mark" data-tip={text} style={{ "--i": n - 1 }}>
      <span class="iq-mark__art" data-missed={!done?.outcome || undefined}>
        {Art && <Art size={40} />}
      </span>
      <Pips outcome={done?.outcome ?? 0} />
      <span class="sr-only">{text}</span>
    </li>
  );
}

/** Whose score it is, by no standard, and what its two ends stand for. */
export function ScoreNotes() {
  const t = useT();
  return (
    <div class="iq-notes">
      <p>{t("iq.ownScore")}</p>
      <p>{t("iq.ends", { size: String(SIZE) })}</p>
    </div>
  );
}

/**
 * The result of a test. `fresh`: it was just reached, so it is the page's own
 * heading and the brain fills; else the page around it has the notes on the score.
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
  const [sharing, setSharing] = useState(false);
  const { score, margin, size, done, trend } = result;
  const [low, high] = rangeOf(score, margin);
  const Title = fresh ? "h1" : "h2";
  const isLeft = done.length < size;
  const outcomes = ([3, 2, 1, 0] as const).filter(
    (o) => (o === 0 && isLeft) || done.some((d) => d.outcome === o),
  );
  return (
    <section class="card iq-result" data-fresh={fresh || undefined}>
      <div class="iq-result__top">
        <Title class="section-title">
          {t(fresh ? "iq.result" : "iq.lastResult")}
        </Title>
        {/* Keyed: a load may bring a newer result to a page that shows an old one */}
        <Score key={score} value={score} fills={fresh} />
        <p class="iq-result__range">
          {t("iq.range", { low: String(low), high: String(high) })}
        </p>
        <Button
          variant={fresh ? "primary" : "secondary"}
          icon="share"
          class="iq-result__share"
          onClick={() => setSharing(true)}
        >
          {t("iq.share")}
        </Button>
      </div>
      {news && <p class="iq-result__note">{news}</p>}
      {trend?.clear && (
        <p>
          {t(trend.change > 0 ? "iq.trendUp" : "iq.trendDown", {
            n: String(Math.abs(trend.change)),
          })}
        </p>
      )}
      {isLeft && <p class="iq-result__note">{t("iq.wasLeft")}</p>}
      <p class="iq-result__solved">
        {t("iq.solvedOf", {
          n: String(done.filter((d) => d.outcome > 0).length),
          size: String(size),
        })}
      </p>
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
      {sharing && (
        <ShareResult result={result} onClose={() => setSharing(false)} />
      )}
    </section>
  );
}
