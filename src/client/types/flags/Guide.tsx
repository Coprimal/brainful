import { GuideTabs } from "../../help/GuideTabs";
import { TapDemo } from "../../help/TapDemo";
import type { Locale } from "../../i18n";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import { Flag } from "./Flag.tsx";
import {
  countriesOf,
  LESSONS,
  type Lesson,
  RESTS,
  RULES,
  STAYS,
  type Strip,
  TAPS,
} from "./guide-data";
import { NAMES } from "./names.ts";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The flags guide: a tab for each way of playing. The hand picks one country
// wrong, the next one right, then the first one again as it comes back.

const Sign = ({ right }: { right: boolean }) => (
  <span class={right ? "flagsg-sign is-right" : "flagsg-sign"}>
    <Icon name={right ? "check" : "close"} size={11} />
  </span>
);

function Demo({ lesson, locale }: { lesson: Lesson; locale: Locale }) {
  const nameOf = (code: string) => NAMES.get(code)?.[locale] ?? code;
  const all = countriesOf(lesson).length;
  let done = 0;
  return (
    <TapDemo locale={locale} text={lesson.text} taps={TAPS} bands={RESTS}>
      <div class="flagsg" data-show={lesson.show}>
        {lesson.stages.map(({ ask, answers, tap }, i) => {
          const was = done;
          if (tap === ask) done++;
          return (
            // Each country covers the one before, once its mark has stood
            <div
              key={TAPS[i]}
              class="flagsg-stage"
              data-after={i - 1}
              style={{ "--stay": `${STAYS[i - 1] ?? 0}ms` }}
            >
              <span class="flagsg-count">
                {was} / {all}
              </span>
              {done > was && (
                <span class="flagsg-count is-next" data-after={i}>
                  {done} / {all}
                </span>
              )}
              <span class="flagsg-ask">
                {lesson.show === "name" ? nameOf(ask) : <Flag code={ask} />}
              </span>
              <span class="flagsg-answers">
                {answers.map((code) => (
                  <span
                    key={code}
                    class="flagsg-answer"
                    data-tap={code === tap ? TAPS[i] : undefined}
                  >
                    {lesson.show === "name" ? (
                      <Flag code={code} />
                    ) : (
                      nameOf(code)
                    )}
                    {(code === ask || code === tap) && (
                      <span
                        class={
                          code === ask ? "flagsg-ring is-right" : "flagsg-ring"
                        }
                        data-after={i}
                      >
                        <Sign right={code === ask} />
                      </span>
                    )}
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
    </TapDemo>
  );
}

/** Three countries of a round, small: a wrong one is there again at the end. */
const STRIPS: Record<Exclude<Strip, "clock">, readonly [string, boolean][]> = {
  back: [
    ["jp", false],
    ["vn", true],
    ["jp", true],
  ],
  all: [
    ["ca", true],
    ["vn", true],
    ["jp", true],
  ],
};

const Picture = ({ strip }: { strip: Strip }) => (
  <span class="flagsg-strip">
    {strip === "clock" ? (
      <Icon name="clock" size={24} />
    ) : (
      STRIPS[strip].map(([code, right], i) => (
        <span key={i} class="flagsg-mini">
          <Flag code={code} />
          <Sign right={right} />
        </span>
      ))
    )}
  </span>
);

export default function FlagsGuide({ locale }: GuideProps) {
  return (
    <GuideTabs
      id="flagsg"
      names={LESSONS.map(({ name }) => name)}
      locale={locale}
    >
      {(on) => {
        const lesson = LESSONS[on];
        return (
          <>
            {lesson && <Demo key={on} lesson={lesson} locale={locale} />}
            <ul class="guide-rules">
              {RULES.map(({ text, strip }) => (
                <li key={strip}>
                  <Picture strip={strip} />
                  <span>{text[locale]}</span>
                </li>
              ))}
            </ul>
          </>
        );
      }}
    </GuideTabs>
  );
}
