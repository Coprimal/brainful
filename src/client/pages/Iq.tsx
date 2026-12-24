import { useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { SIZE } from "../../core/iq.ts";
import { openSignIn } from "../account/SignIn";
import { useLocale, useT } from "../i18n";
import { IqArt } from "../iq/Art";
import { useNews } from "../iq/news.ts";
import { useNextOn } from "../iq/next.ts";
import { ResultCard, ScoreNotes } from "../iq/Result";
import { type IqState, loadIq, openTest, useIq } from "../iq/state.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";
import "../iq/iq.css";
import "../iq/strings";

/** What a player must know before the first Start. */
const RULES = [
  ["clock", "iq.length"],
  ["calendar", "iq.weekly"],
  ["up", "iq.faster"],
  ["play", "iq.clock"],
  ["flag", "iq.leftOver"],
  ["shuffle", "iq.known"],
] as const;

/** /iq: what the test is, the one thing to do now, and the last result. */
export function Iq() {
  const t = useT();
  const { route } = useLocation();
  const newsOf = useNews();
  const state = useIq((goesOn) => {
    if (goesOn) route("/play/iq");
  });
  return (
    <section class="page-body iq-page">
      <TabTitle text={t("iq.name")} />
      <header class="iq-page__head">
        <IqArt size={48} />
        <h1 class="page-title">{t("iq.name")}</h1>
      </header>
      <p>{t("iq.intro", { size: String(SIZE) })}</p>
      <ul class="iq-rules">
        {RULES.map(([icon, text]) => (
          <li key={text}>
            <Icon name={icon} size={16} />
            {t(text)}
          </li>
        ))}
      </ul>
      <ScoreNotes />
      <Action state={state} />
      {state.kind === "ready" && state.last && (
        <ResultCard
          result={state.last}
          news={state.test ? undefined : newsOf(state.resent, state.last.done)}
        />
      )}
    </section>
  );
}

/** One line and one button at most, in the same room for every state. */
function Action({ state }: { state: IqState }) {
  const t = useT();
  const locale = useLocale();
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
    const time = new Date(closesAt).toLocaleString(locale, {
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
