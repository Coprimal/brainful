import { BOARD_TESTS, BOARD_WEEKS, rangeOf } from "../../core/iq.ts";
import { useLanguage, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { Icon } from "../ui/Icon";
import { useNextOn } from "./next.ts";
import { type IqState, loadIq, type PastTest, useIq } from "./state.ts";
import "./history.css";
import "./strings";

type Ready = Extract<IqState, { kind: "ready" }>;

/** Half a year of weekly tests. */
const SHOWN = 26;

/** As the weeks of the test: in UTC. `dated`: with a year that is not this one. */
function dateOf({ at }: PastTest, language: string, dated = false): string {
  const date = new Date(at);
  const old = date.getUTCFullYear() !== new Date().getUTCFullYear();
  return date.toLocaleDateString(language, {
    day: "numeric",
    month: "short",
    year: dated && old ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

const rangeText = ({ score, margin }: PastTest) =>
  `${rangeOf(score, margin).join("–")}%`;

/** On the player's own profile: how the weekly test went so far. */
export function IqHistory() {
  const t = useT();
  const state = useIq();
  if (state.kind === "guest") return null;
  return (
    <section class="profile__part" aria-busy={state.kind === "loading"}>
      <h2 class="section-title">{t("iq.name")}</h2>
      {state.kind === "loading" && <div class="skel iq-history__wait" />}
      {state.kind === "failed" && <LoadFailed onRetry={() => void loadIq()} />}
      {state.kind === "ready" && (
        <>
          {state.history.length > 0 ? (
            <Past state={state} />
          ) : (
            <p>{t("iq.noHistory")}</p>
          )}
          <WhatNow state={state} />
        </>
      )}
    </section>
  );
}

function Past({ state: { history, average, trend } }: { state: Ready }) {
  const t = useT();
  const tests = history.slice(-SHOWN);
  return (
    <>
      <dl class="stats iq-stats">
        <div class="stats__item">
          <dt>
            {average
              ? t(average.tests === 1 ? "iq.averageOne" : "iq.averageOf", {
                  n: String(average.tests),
                })
              : t("iq.averageNone", { n: String(BOARD_WEEKS) })}
          </dt>
          <dd>
            <bdi>
              {average ? `${average.score}%` : "–"}
              {average && (
                <span class="iq-stats__margin"> ± {average.margin}</span>
              )}
            </bdi>
          </dd>
        </div>
        <div class="stats__item">
          <dt>{t("iq.best")}</dt>
          <dd>{Math.max(...history.map((p) => p.score))}%</dd>
        </div>
        <div class="stats__item">
          <dt>{t("iq.tests")}</dt>
          <dd>{history.length}</dd>
        </div>
      </dl>
      {trend && (
        <p>
          {trend.clear
            ? t(trend.change > 0 ? "iq.trendUp" : "iq.trendDown", {
                n: String(Math.abs(trend.change)),
              })
            : t("iq.trendNone")}
        </p>
      )}
      <Chart tests={tests} />
      <Numbers tests={tests} />
    </>
  );
}

/**
 * Only for the eye: `Numbers` has the same for everyone. Its time runs from
 * left to right in every language; its words read as theirs do.
 */
function Chart({ tests }: { tests: PastTest[] }) {
  const t = useT();
  const language = useLanguage();
  /** The middle of column `i`, 0 to 1. */
  const middle = (i: number) => (i + 0.5) / tests.length;
  const line = tests.flatMap(({ average }, i) =>
    average === null ? [] : [`${100 * middle(i)},${100 - average}`],
  );
  const hasLine = line.length > 1;
  const ends = tests.length > 1 ? [tests[0], tests[tests.length - 1]] : tests;
  return (
    <div
      class="iq-chart"
      style={{ "--n": tests.length }}
      dir="ltr"
      aria-hidden="true"
    >
      <ul class="iq-chart__legend" dir="auto">
        <li>
          <span class="iq-chart__dot" />
          {t("iq.legendScore")}
        </li>
        {hasLine && (
          <li>
            <span class="iq-chart__dash" />
            {t("iq.legendAverage", { n: String(BOARD_TESTS) })}
          </li>
        )}
      </ul>
      <div class="iq-chart__plot">
        {[0, 50, 100].map((y) => (
          <span key={y} class="iq-chart__grid" style={{ "--y": y }}>
            {y}%
          </span>
        ))}
        <div class="iq-chart__cols">
          {tests.map((test, i) => {
            const [low, high] = rangeOf(test.score, test.margin);
            const text = t(
              test.average === null ? "iq.pointAlone" : "iq.point",
              {
                date: dateOf(test, language),
                score: String(test.score),
                range: rangeText(test),
                average: String(test.average),
              },
            );
            return (
              <div
                key={test.at}
                class="iq-chart__col"
                data-tip={text}
                style={{
                  "--at": middle(i),
                  "--score": test.score,
                  "--low": low,
                  "--high": high,
                }}
              >
                <span class="iq-chart__margin" />
                <span class="iq-chart__dot" />
              </div>
            );
          })}
          {hasLine && (
            <svg
              class="iq-chart__line"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polyline points={line.join(" ")} />
            </svg>
          )}
        </div>
      </div>
      <div class="iq-chart__dates">
        {ends.map((test) => (
          <span key={test.at} dir="auto">
            {dateOf(test, language)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Numbers({ tests }: { tests: PastTest[] }) {
  const t = useT();
  const language = useLanguage();
  return (
    <details class="iq-numbers">
      <summary>{t("iq.numbers")}</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">{t("iq.date")}</th>
            <th scope="col">{t("iq.score")}</th>
            <th scope="col">{t("iq.scoreRange")}</th>
            <th scope="col">{t("iq.average")}</th>
          </tr>
        </thead>
        <tbody>
          {[...tests].reverse().map((test) => (
            <tr key={test.at}>
              <th scope="row">{dateOf(test, language, true)}</th>
              <td>{test.score}%</td>
              <td>
                <bdi>{rangeText(test)}</bdi>
              </td>
              <td>{test.average === null ? "–" : `${test.average}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function WhatNow({ state: { test, next } }: { state: Ready }) {
  const t = useT();
  const nextOn = useNextOn();
  // Opened but never started, it is as good as new.
  const isOpen = test !== null && test.closesAt !== null;
  if (!test && next) {
    return (
      <p class="iq-history__next">
        <Icon name="calendar" size={16} />
        {nextOn(next)}
      </p>
    );
  }
  return (
    <a
      class="btn btn--secondary btn--md iq-history__go"
      href={isOpen ? "/play/iq" : "/iq"}
    >
      {t(isOpen ? "iq.goOn" : "iq.take")}
    </a>
  );
}
