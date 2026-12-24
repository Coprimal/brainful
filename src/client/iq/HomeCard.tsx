import { useLocation } from "preact-iso";
import { SIZE } from "../../core/iq.ts";
import { addMessages, useT } from "../i18n";
import { Icon } from "../ui/Icon";
import { IqArt } from "./Art";
import { useNextOn } from "./next.ts";
import { type IqState, useIq } from "./state.ts";
import "../daily/daily.css";
import "../home/home.css";

// In the first bundle: never the result, the test or their texts.

addMessages({
  en: {
    "iq.homeText":
      "Once a week, {size} puzzles show how much of your brain power you use.",
    "iq.homeNow": "This week's test is waiting for you.",
    "iq.homeOpen": "Your test is open: puzzle {n} of {size}.",
  },
  vi: {
    "iq.homeText":
      "Mỗi tuần một lần, {size} câu đố đo xem bạn dùng bao nhiêu công suất não bộ.",
    "iq.homeNow": "Bài của tuần này đang chờ bạn.",
    "iq.homeOpen": "Bài của bạn đang mở: câu {n} trên {size}.",
  },
});

/** Null while it loads; what the test is for a guest, or without an answer. */
function useText(state: IqState): string | null {
  const t = useT();
  const nextOn = useNextOn();
  if (state.kind === "loading") return null;
  if (state.kind !== "ready") return t("iq.homeText", { size: String(SIZE) });
  const { test, next } = state;
  // Opened but never started, it is as good as new.
  if (test && test.closesAt !== null) {
    const { n, size } = test;
    return t("iq.homeOpen", { n: String(n), size: String(size) });
  }
  return !test && next ? nextOn(next) : t("iq.homeNow");
}

/** The weekly test, like a daily pick: how it stands, and the way there. */
export function HomeCard() {
  const t = useT();
  const { route } = useLocation();
  const state = useIq((goesOn) => route(goesOn ? "/play/iq" : "/iq"));
  const text = useText(state);
  const isOpen = state.kind === "ready" && state.test?.closesAt != null;
  return (
    <a
      class="pick home__iq"
      href={isOpen ? "/play/iq" : "/iq"}
      style={{ "--card-accent": "var(--navy)" }}
    >
      <span class="pick__art">
        <IqArt size={40} />
      </span>
      <span class="pick__text">
        <span class="pick__name">{t("iq.name")}</span>
        <span class="pick__label" aria-busy={text === null}>
          {text ?? <span class="skel home__iq-wait" />}
        </span>
      </span>
      <Icon name="next" size={16} class="pick__go" />
    </a>
  );
}
