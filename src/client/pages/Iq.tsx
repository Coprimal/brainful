import { useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { SIZE } from "../../core/iq.ts";
import { openSignIn } from "../account/SignIn";
import { useLanguage, useT } from "../i18n";
import { About } from "../iq/About";
import { Bands } from "../iq/Bands";
import { Brain } from "../iq/Brain";
import { ClockArt, FastArt, WeekArt } from "../iq/facts";
import { useNews } from "../iq/news.ts";
import { useNextOn } from "../iq/next.ts";
import { DonePath, SamplePath } from "../iq/Path";
import { ShareResult } from "../iq/ShareResult";
import { PIECE } from "../iq/shape.ts";
import {
  type IqState,
  loadIq,
  openTest,
  type Result,
  useIq,
} from "../iq/state.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";
import "../iq/iq.css";
import "../iq/page.css";
import "../iq/strings";

/** What a test is like, each with its picture. */
const FACTS = [
  ["time", ClockArt],
  ["week", WeekArt],
  ["fast", FastArt],
] as const;

/** Behind the brain, as in the picture to share. */
const CORNERS = ["coral", "sky", "sun", "mint"] as const;

/** /iq: what the test is and how the last one went, mostly in pictures. */
export function Iq() {
  const t = useT();
  const { route } = useLocation();
  const newsOf = useNews();
  const state = useIq((goesOn) => {
    if (goesOn) route("/play/iq");
  });
  const last = state.kind === "ready" ? state.last : null;
  const news =
    state.kind === "ready" && last && !state.test
      ? newsOf(state.resent, last.done)
      : undefined;
  const size = String(last?.size ?? SIZE);
  const [about, setAbout] = useState(false);
  const help = (
    <Button
      variant="icon"
      size="sm"
      icon="help"
      label={t("iq.more")}
      onClick={() => setAbout(true)}
    />
  );
  return (
    <section class="page-body iq-page iq-home">
      <TabTitle text={t("iq.name")} />
      <header class="iq-hero">
        {CORNERS.map((color) => (
          <svg
            key={color}
            class="iq-hero__piece"
            viewBox="0 -28 100 128"
            fill={`var(--${color}-100)`}
            aria-hidden="true"
            focusable="false"
          >
            <path d={PIECE} />
          </svg>
        ))}
        <Brain level={state.kind === "loading" ? 0 : (last?.score ?? 100)} />
        <div class="iq-hero__help">{help}</div>
        <div class="iq-hero__text">
          <h1 class="page-title">{t("iq.name")}</h1>
          <div class="iq-hero__say">
            {last ? (
              <>
                <p class="iq-hero__score">
                  <span class="sr-only">{t("iq.lastResult")}: </span>
                  {last.score}%
                </p>
                <p>{t("iq.brainPower")}</p>
              </>
            ) : (
              state.kind !== "loading" && <p>{t("iq.intro", { size })}</p>
            )}
          </div>
          <Action state={state} />
        </div>
      </header>
      {news && <p class="iq-result__note">{news}</p>}
      <section class="iq-way" aria-busy={state.kind === "loading"}>
        {last ? (
          <LastTest result={last} />
        ) : state.kind === "loading" ? (
          <div class="skel iq-way__wait" />
        ) : (
          <>
            <h2 class="section-title">{t("iq.way")}</h2>
            <SamplePath />
          </>
        )}
      </section>
      <section class="iq-levels">
        <div class="iq-levels__head">
          <h2 class="section-title">{t("iq.bands")}</h2>
          {help}
        </div>
        <Bands score={last?.score} />
      </section>
      <ul class="iq-facts">
        {FACTS.map(([fact, Art]) => (
          <li key={fact}>
            <Art />
            <strong>{t(`iq.${fact}`)}</strong>
            <span class="note">{t(`iq.${fact}Note`)}</span>
          </li>
        ))}
      </ul>
      {about && <About size={size} onClose={() => setAbout(false)} />}
    </section>
  );
}

/** The way the last test went, and what to do with its result. */
function LastTest({ result }: { result: Result }) {
  const t = useT();
  const [sharing, setSharing] = useState(false);
  const { done, size } = result;
  return (
    <>
      <div class="iq-way__head">
        <div>
          <h2 class="section-title">{t("iq.lastTest")}</h2>
          <p class="note">
            {t("iq.solvedOf", {
              n: String(done.filter((d) => d.outcome > 0).length),
              size: String(size),
            })}
            {" · "}
            <a href="/profile">{t("iq.history")}</a>
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon="share"
          onClick={() => setSharing(true)}
        >
          {t("iq.shareShort")}
        </Button>
      </div>
      {done.length < size && <p class="iq-result__note">{t("iq.wasLeft")}</p>}
      <DonePath done={done} size={size} />
      {sharing && (
        <ShareResult result={result} onClose={() => setSharing(false)} />
      )}
    </>
  );
}

/** One line and one button at most, in the same room for every state. */
function Action({ state }: { state: IqState }) {
  const t = useT();
  const language = useLanguage();
  const nextOn = useNextOn();
  const { route } = useLocation();
  const [step, setStep] = useState<"idle" | "busy" | "failed" | "signed-out">(
    "idle",
  );
  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  const begin = async () => {
    if (step === "busy") return;
    setStep("busy");
    const opened = await openTest();
    if (!live.current) return;
    if (opened.kind === "open") return route("/play/iq");
    if (opened.kind === "gone") return setStep("idle"); // another player's
    // This week's is used after all: the state has the date by now, and shows it.
    setStep(opened.kind === "signed-out" ? "signed-out" : "failed");
  };

  if (state.kind === "loading") {
    return (
      <div class="iq-page__go" aria-busy="true">
        {state.resending && <p role="status">{t("iq.resending")}</p>}
        <span class="wait" role="status" aria-label={t("common.loading")}>
          <span class="spinner" />
        </span>
      </div>
    );
  }
  if (state.kind !== "ready") {
    return state.kind === "guest" ? (
      <div class="iq-page__go">
        <p>{t(step === "signed-out" ? "iq.signedOut" : "iq.guest")}</p>
        <Button onClick={openSignIn}>{t("signIn.button")}</Button>
      </div>
    ) : (
      <div class="iq-page__go" role="alert">
        <p>{t("common.failed")}</p>
        <Button variant="secondary" onClick={() => void loadIq()}>
          {t("iq.again")}
        </Button>
      </div>
    );
  }
  const { test, next } = state;
  const closesAt = test?.closesAt ?? null;
  if (step !== "busy" && closesAt !== null) {
    const time = new Date(closesAt).toLocaleString(language, {
      day: "numeric",
      month: "long",
      hour: "numeric",
      minute: "2-digit",
    });
    return (
      <div class="iq-page__go">
        <p>{t("iq.openUntil", { time })}</p>
        <a class="btn btn--primary btn--md" href="/play/iq">
          {t("iq.goOn")}
        </a>
      </div>
    );
  }
  if (!test && next) {
    return (
      <div class="iq-page__go">
        <p class="iq-page__next">
          <Icon name="calendar" size={16} />
          {nextOn(next)}
        </p>
      </div>
    );
  }
  return (
    <div class="iq-page__go">
      <p role="status">
        {t(
          step === "failed"
            ? "common.failed"
            : step === "signed-out"
              ? "iq.signedOut"
              : "iq.beginNote",
        )}
      </p>
      <Button aria-busy={step === "busy"} onClick={begin}>
        {t("iq.begin")}
      </Button>
    </div>
  );
}
