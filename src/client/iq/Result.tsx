import { useEffect, useState } from "preact/hooks";
import { bandOf, type Outcome, rangeOf, SIZE } from "../../core/iq.ts";
import { useLocale, useT } from "../i18n";
import { lessMotion } from "../store/prefs.ts";
import { clientType } from "../types/registry";
import { Button } from "../ui/Button";
import { Bands } from "./Bands";
import { Brain } from "./Brain";
import { ShareResult } from "./ShareResult";
import type { Done, Result } from "./state.ts";
import "../level/shell.css";
import "./iq.css";
import "./strings";

/**
 * The empty brain is seen first; then it fills, as the number counts up. The
 * delays of `.iq-mark` and `.iq-result__range` in iq.css go by both.
 */
const WAIT_MS = 350;
const FILL_MS = 1600;

/** The brain and the score: both go up from 0 once, together. */
function Score({ value }: { value: number }) {
  const t = useT();
  /** How far it is, 0 to 1. */
  const [done, setDone] = useState(() => (lessMotion() ? 1 : 0));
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

/**
 * The tile of puzzle `n`, and how it went in words; without `done` the test
 * ended before it was started.
 */
export function useMark(n: number, done: Done | undefined) {
  const t = useT();
  const locale = useLocale();
  const client = done && clientType(done.type);
  const text = done
    ? t("iq.mark", {
        n: String(n),
        type: client?.name[locale] ?? done.type,
        outcome: t(`iq.outcome.${done.outcome}`),
      })
    : t("iq.markLeft", { n: String(n) });
  return { art: client?.art, text };
}

function Mark({ n, done }: { n: number; done: Done | undefined }) {
  const { art: Art, text } = useMark(n, done);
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
function ScoreNotes() {
  const t = useT();
  return (
    <div class="iq-notes">
      <p>{t("iq.ownScore")}</p>
      <p>{t("iq.ends", { size: String(SIZE) })}</p>
      <p>{t("iq.bandsNote")}</p>
    </div>
  );
}

/** The result a test just reached: the page's own heading, and the brain fills. */
export function ResultCard({ result }: { result: Result }) {
  const t = useT();
  const [sharing, setSharing] = useState(false);
  const { score, margin, size, done, trend } = result;
  const [low, high] = rangeOf(score, margin);
  const isLeft = done.length < size;
  const outcomes = ([3, 2, 1, 0] as const).filter(
    (o) => (o === 0 && isLeft) || done.some((d) => d.outcome === o),
  );
  return (
    <section class="card iq-result">
      <div class="iq-result__top">
        <h1 class="section-title">{t("iq.result")}</h1>
        <Score value={score} />
        <p class="iq-result__band">
          {t("iq.bandIs", { band: t(`iq.band.${bandOf(score)}`) })}
        </p>
        <p class="iq-result__range">
          {t("iq.range", { low: String(low), high: String(high) })}
        </p>
        <Button
          icon="share"
          class="iq-result__share"
          onClick={() => setSharing(true)}
        >
          {t("iq.share")}
        </Button>
      </div>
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
      <div class="iq-result__bands">
        <Bands score={score} />
      </div>
      <ScoreNotes />
      {sharing && (
        <ShareResult result={result} onClose={() => setSharing(false)} />
      )}
    </section>
  );
}
