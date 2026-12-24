import { useLocale, useT } from "../i18n";
import { clientType } from "../types/registry";
import type { Done } from "./state.ts";
import "./iq.css";
import "./strings";

/** The puzzles of a test: the closed ones by outcome, the current one `n`. */
export function Dots({
  size,
  n,
  done,
}: {
  size: number;
  n: number;
  done: readonly Pick<Done, "type" | "outcome">[];
}) {
  const t = useT();
  const locale = useLocale();
  const textOf = (i: number) => {
    const closed = done[i];
    if (!closed)
      return t("iq.progress", { n: String(i + 1), size: String(size) });
    return t("iq.mark", {
      n: String(i + 1),
      type: clientType(closed.type)?.name[locale] ?? closed.type,
      outcome: t(`iq.outcome.${closed.outcome}`),
    });
  };
  return (
    <ol class="iq__dots">
      {Array.from({ length: size }, (_, i) => {
        const isCurrent = !done[i] && i + 1 === n;
        const isLeft = !done[i] && !isCurrent;
        return (
          <li
            key={i}
            class="iq__dot"
            data-outcome={done[i]?.outcome}
            aria-current={isCurrent ? "step" : undefined}
            aria-hidden={isLeft ? "true" : undefined}
          >
            {!isLeft && <span class="sr-only">{textOf(i)}</span>}
          </li>
        );
      })}
    </ol>
  );
}
