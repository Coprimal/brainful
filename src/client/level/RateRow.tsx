import { useRef, useState } from "preact/hooks";
import type { Difficulty, Level } from "../../core/level.ts";
import { ANSWERS, type Answer } from "../../core/vote.ts";
import { useAdmin } from "../admin.ts";
import { api } from "../api.ts";
import { addMessages, useT } from "../i18n";
import { DIFFICULTIES } from "../store/prefs.ts";
import { said } from "../store/skill.ts";
import { Button } from "../ui/Button";
import { toast } from "../ui/Toast";
import "./strings";
import { sendVerdict, useJudge } from "./verdict.ts";

addMessages({
  en: {
    "rate.title": "How was this level?",
    "rate.too-easy": "Too easy",
    "rate.about-right": "About right",
    "rate.too-hard": "Too hard",
  },
  vi: {
    "rate.title": "Bạn thấy màn này thế nào?",
    "rate.too-easy": "Quá dễ",
    "rate.about-right": "Vừa sức",
    "rate.too-hard": "Quá khó",
  },
});

/**
 * Asked under the solved card: players once, after the first solve of a level;
 * the admin on the local site after every solve, for the repository.
 */
export function RateRow({ level, first }: { level: Level; first: boolean }) {
  const t = useT();
  const admin = useAdmin();
  const judge = useJudge();
  const [picked, setPicked] = useState<Answer | Difficulty>();
  const [kept, setKept] = useState(false);
  const told = useRef(false); // the skill moves once, also when sent again
  if (!judge && (admin || !first)) return null;

  const pick = async (
    answer: Answer | Difficulty,
    send: () => Promise<unknown>,
  ) => {
    if (picked !== undefined) return;
    setPicked(answer);
    try {
      await send();
      setKept(true);
    } catch {
      setPicked(undefined);
      toast(t("common.failed"));
    }
  };
  const choice = (
    answer: Answer | Difficulty,
    text: string,
    send: () => Promise<unknown>,
  ) => (
    <Button
      key={answer}
      variant="secondary"
      size="sm"
      aria-pressed={picked === answer}
      aria-busy={picked !== undefined}
      onClick={() => pick(answer, send)}
    >
      {t(text)}
    </Button>
  );
  return (
    <section class="rate">
      <p class="rate__title" role="status">
        {t(kept ? "feedback.thanks" : judge ? "feedback.judge" : "rate.title")}
      </p>
      <div class="rate__choices">
        {judge
          ? DIFFICULTIES.map((d) =>
              choice(d, `difficulty.${d}`, () => sendVerdict(level, d)),
            )
          : ANSWERS.map((vote) =>
              choice(vote, `rate.${vote}`, () => {
                if (!told.current) said(level.type, vote);
                told.current = true;
                return api("POST", "/api/votes", {
                  levelId: level.id,
                  vote,
                  solved: true,
                });
              }),
            )}
      </div>
    </section>
  );
}
