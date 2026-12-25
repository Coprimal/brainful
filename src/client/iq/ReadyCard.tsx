import { useEffect, useRef, useState } from "preact/hooks";
import { openSignIn } from "../account/SignIn";
import { HelpDialog } from "../help/HelpDialog";
import { useLocale, useT } from "../i18n";
import { formatClock } from "../level/Timer";
import { clientType } from "../types/registry";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { FirmButton } from "./buttons";
import { Dots } from "./Dots";
import { useParts } from "./parts.ts";
import { type Card, startPuzzle, type TestState } from "./state.ts";
import "../level/shell.css";
import "./iq.css";
import "./strings";

/** A test whose next puzzle has not started. */
export type Waiting = Extract<TestState, { card: Card }>;

type Props = {
  test: Waiting;
  /** What became of an answer that was kept over a reload. */
  news?: string;
  /** Start takes the focus: the player comes from the puzzle before. */
  focus: boolean;
  onGone(): void;
};

/**
 * What comes next, without its level or board. The clock starts with Start;
 * the state then has the running puzzle, and TestFlow shows it.
 */
export function ReadyCard({ test, news, focus, onGone }: Props) {
  const t = useT();
  const locale = useLocale();
  const { id, n, size, done, card } = test;
  const client = clientType(card.type);
  const Art = client?.art;
  const [step, setStep] = useState<"ready" | "busy" | "failed" | "signed-out">(
    "ready",
  );
  const [replaced, setReplaced] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const goRef = useRef<HTMLDivElement>(null);
  // Ahead, so that Start finds the board and "How to play" its guide.
  useParts(card.type);
  useEffect(() => {
    client?.guide().catch(() => {}); // the dialog says so
  }, [client]);
  useEffect(() => {
    if (focus)
      goRef.current?.querySelector<HTMLElement>(".btn--primary")?.focus();
  }, []);

  const start = async () => {
    setStep("busy");
    const reply = await startPuzzle({ id, n });
    // Those are in the state by now, and this card goes.
    if (reply.kind === "running" || reply.kind === "closed") return;
    if (reply.kind === "gone") return onGone();
    if (reply.kind === "card") setReplaced(true);
    if (reply.kind === "card") return setStep("ready");
    setStep(reply.kind === "signed-out" ? "signed-out" : "failed");
  };

  const says =
    step === "signed-out"
      ? t("iq.signedOut")
      : step === "failed"
        ? t("common.failed")
        : replaced
          ? t("iq.replaced")
          : news;
  return (
    <section class="page-body iq-ready">
      <div class="card iq-ready__card">
        <Dots size={size} n={n} done={done} />
        <h1 class="iq-ready__n">
          {t("iq.progress", { n: String(n), size: String(size) })}
        </h1>
        {Art && <Art size={72} />}
        <div id="iq-facts" class="iq-ready__facts">
          <p class="card__title">{client?.name[locale] ?? card.type}</p>
          <p class="iq-ready__limit">
            <Icon name="clock" size={16} />
            {t("iq.limit", { time: formatClock(card.limit) })}
          </p>
          {card.once && <p>{t("iq.once")}</p>}
          <p class="iq-ready__note">{t("iq.clockStarts")}</p>
        </div>
        <div class="iq-ready__says" role="status">
          {says && <p key={says}>{says}</p>}
        </div>
        <div ref={goRef} class="iq-ready__go">
          {client && (
            <Button
              variant="secondary"
              icon="help"
              onClick={() => setHelpOpen(true)}
            >
              {t("level.help")}
            </Button>
          )}
          {step === "signed-out" ? (
            <Button onClick={openSignIn}>{t("signIn.button")}</Button>
          ) : (
            <FirmButton
              busy={step === "busy"}
              describedBy="iq-facts"
              onClick={start}
            >
              {t("iq.start")}
            </FirmButton>
          )}
        </div>
      </div>
      {helpOpen && client && (
        <HelpDialog
          guide={client.guide}
          typeName={client.name.en}
          complex={client.complexGuide}
          onClose={() => setHelpOpen(false)}
        />
      )}
    </section>
  );
}
