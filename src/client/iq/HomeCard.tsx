import { useId } from "preact/hooks";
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
    "iq.homeScore": "Your last result: {score}%",
    "iq.homeTip": "Your last IQ test result. Click for the details.",
  },
  vi: {
    "iq.homeText":
      "Mỗi tuần một lần, {size} câu đố đo xem bạn dùng bao nhiêu công suất não bộ.",
    "iq.homeNow": "Bài của tuần này đang chờ bạn.",
    "iq.homeOpen": "Bài của bạn đang mở: câu {n} trên {size}.",
    "iq.homeScore": "Kết quả gần nhất của bạn: {score}%",
    "iq.homeTip":
      "Kết quả bài kiểm tra IQ gần nhất của bạn. Bấm để xem chi tiết.",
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

/** One wave after the other, 100 wide and 6 high, over all that is below. */
const WAVES = "M-100 0q25-12 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0V200H-100Z";

/**
 * The last score in a square that is as full as the score is high, like a
 * glass: two waves that run on. The level goes from below the square (0) to
 * above it (100), crests and troughs too.
 */
function ScoreTile({ score }: { score: number }) {
  const t = useT();
  const id = useId();
  const y = 109 - 1.18 * score;
  return (
    <a
      class="pick home__iq-score"
      href="/iq"
      style={{ "--card-accent": "var(--navy)" }}
      aria-label={t("iq.homeScore", { score: String(score) })}
      data-tip={t("iq.homeTip")}
    >
      <span class="home__iq-fill">
        <svg
          viewBox="0 0 150 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient
              id={id}
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="-6"
              x2="0"
              y2={100 - y}
            >
              <stop offset="0" stop-color="var(--sky-200)" />
              <stop offset="1" stop-color="var(--sky)" />
            </linearGradient>
          </defs>
          <g transform={`translate(0 ${y})`}>
            <g transform="translate(-50 -3)">
              <path class="home__iq-wave home__iq-wave--back" d={WAVES} />
            </g>
            <path class="home__iq-wave" d={WAVES} fill={`url(#${id})`} />
          </g>
        </svg>
      </span>
      <span class="home__iq-num">{score}%</span>
    </a>
  );
}

/**
 * The weekly test, like a daily pick: how it stands, and the way there. Before
 * it, in a square, the player's last score, once there is one.
 */
export function HomeCard() {
  const t = useT();
  const { route } = useLocation();
  const state = useIq((goesOn) => route(goesOn ? "/play/iq" : "/iq"));
  const text = useText(state);
  const isOpen = state.kind === "ready" && state.test?.closesAt != null;
  const score = state.kind === "ready" ? state.last?.score : undefined;
  return (
    <div class="home__iq-row">
      {score !== undefined && <ScoreTile score={score} />}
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
    </div>
  );
}
