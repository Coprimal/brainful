import { useLocation } from "preact-iso";
import { SIZE } from "../../core/iq.ts";
import { addMessages, useT } from "../i18n";
import { Icon } from "../ui/Icon";
import { Brain } from "./Brain";
import { useNextOn } from "./next.ts";
import { type IqState, useIq } from "./state.ts";
import "../home/modes.css";

// In the first bundle: never the result, the test or their texts.

addMessages({
  en: {
    "iq.homeText":
      "Once a week, {size} puzzles show how much of your brain power you use.",
    "iq.homeNow": "This week's test is waiting for you.",
    "iq.homeOpen": "Your test is open: puzzle {n} of {size}.",
    "iq.homeScore": "Last result: {score}%",
    "iq.homeStart": "Take the test",
    "iq.homeOn": "Go on",
    "iq.homeResult": "See the result",
  },
  vi: {
    "iq.homeText":
      "Mỗi tuần một lần, {size} câu đố đo xem bạn dùng bao nhiêu công suất não bộ.",
    "iq.homeNow": "Bài của tuần này đang chờ bạn.",
    "iq.homeOpen": "Bài của bạn đang mở: câu {n} trên {size}.",
    "iq.homeScore": "Kết quả gần nhất: {score}%",
    "iq.homeStart": "Làm bài",
    "iq.homeOn": "Làm tiếp",
    "iq.homeResult": "Xem kết quả",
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

/**
 * The weekly test, large: how it stands, and the way there. The brain is as
 * full as the player's last score is high; full before the first one.
 */
export function HomeCard() {
  const t = useT();
  const { route } = useLocation();
  const state = useIq((goesOn) => route(goesOn ? "/play/iq" : "/iq"));
  const text = useText(state);
  const isOpen = state.kind === "ready" && state.test?.closesAt != null;
  const isWaiting = state.kind === "ready" && !state.test && !!state.next;
  const score = state.kind === "ready" ? state.last?.score : undefined;
  return (
    <a class="mode mode--iq" href={isOpen ? "/play/iq" : "/iq"}>
      <span class="mode__art">
        <Brain level={score ?? 100} />
        {score !== undefined && (
          <span class="chip mode__chip">
            {t("iq.homeScore", { score: String(score) })}
          </span>
        )}
      </span>
      <span class="mode__name">{t("iq.name")}</span>
      <span class="mode__text" aria-busy={text === null}>
        {text ?? <span class="skel mode__wait" />}
      </span>
      <span class="mode__go">
        {t(isOpen ? "iq.homeOn" : isWaiting ? "iq.homeResult" : "iq.homeStart")}
        <Icon name="next" size={14} />
      </span>
    </a>
  );
}
