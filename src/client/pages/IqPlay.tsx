import { useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { openSignIn } from "../account/SignIn";
import { useT } from "../i18n";
import { useNextOn } from "../iq/next.ts";
import { ResultCard } from "../iq/Result";
import { loadIq, type Result, useIq } from "../iq/state.ts";
import { TestFlow } from "../iq/TestFlow";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";
import { LevelSkeleton } from "./LevelSkeleton";
import "../iq/iq.css";
import "../iq/strings";

/**
 * /play/iq: the open test, then its result. That is here only once: without an
 * open test, so after a reload or on the way back too, this page is /iq.
 */
export function IqPlay() {
  const t = useT();
  return (
    <>
      <TabTitle text={t("iq.name")} />
      <Play />
    </>
  );
}

function Play() {
  const t = useT();
  const { route } = useLocation();
  const state = useIq();
  const { kind } = state;
  const [result, setResult] = useState<Result | null>(null);
  /** A guest from the start, not a player whose session ended here. */
  const [isVisitor] = useState(kind === "guest");
  const toIntro = () => route("/iq", true);
  useEffect(() => {
    if (kind !== "ready") setResult(null); // the next player's is another one
    if (kind === "guest" && isVisitor) toIntro();
  }, [kind]);

  if (kind === "loading") {
    // The kept answer goes first, and may not get through for a while.
    return state.resending ? (
      <section class="page-body iq-page">
        <h1 class="page-title">{t("iq.name")}</h1>
        <div class="iq-page__go" role="status">
          <p>{t("iq.resending")}</p>
        </div>
      </section>
    ) : (
      <LevelSkeleton />
    );
  }
  if (kind === "ready") {
    if (result) return <Over result={result} next={state.next} />;
    return (
      <TestFlow
        state={state}
        onOver={(reached) => (reached ? setResult(reached) : toIntro())}
        onGone={toIntro}
      />
    );
  }
  if (isVisitor && kind === "guest") return null; // on the way to /iq
  const signedOut = kind === "guest";
  return (
    <section class="page-body iq-page">
      <h1 class="page-title">{t("iq.name")}</h1>
      <div class="iq-page__go" role="alert">
        <p>{t(signedOut ? "iq.signedOut" : "common.failed")}</p>
        <Button onClick={signedOut ? openSignIn : () => void loadIq()}>
          {t(signedOut ? "signIn.button" : "iq.again")}
        </Button>
      </div>
      <a class="back iq-page__about" href="/iq">
        {t("iq.about")}
      </a>
    </section>
  );
}

/** The end of a test: its result, and when the next one is possible. */
function Over({ result, next }: { result: Result; next: string | null }) {
  const t = useT();
  const nextOn = useNextOn();
  const ref = useRef<HTMLElement>(null);
  // The button that led here is gone: the focus comes to what is new.
  useEffect(() => {
    scrollTo(0, 0);
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section ref={ref} class="page-body iq-page" tabIndex={-1}>
      <ResultCard result={result} fresh />
      {/* The date may come a moment later; never an offer to start again */}
      <div class="iq-page__go">
        <p class="iq-page__next" role="status">
          {next && (
            <>
              <Icon name="calendar" size={16} />
              {nextOn(next)}
            </>
          )}
        </p>
        <a class="btn btn--secondary btn--md" href="/">
          <Icon name="home" size={16} />
          {t("nav.home")}
        </a>
      </div>
    </section>
  );
}
