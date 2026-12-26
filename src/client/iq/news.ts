import { useLocale, useT } from "../i18n";
import { clientType } from "../types/registry";
import type { Done, Resent } from "./state.ts";
import "./strings";

/**
 * What became of an answer that was kept over a reload: "Puzzle 3, Trail:
 * Solved.", and why it does not count when it was late. `done`: its test's.
 */
export function useNews() {
  const t = useT();
  const locale = useLocale();
  return (resent: Resent | null, done: Done[]): string | undefined => {
    if (!resent || resent.outcome === null) return undefined;
    const { n, outcome } = resent;
    const type = done[n - 1]?.type ?? "";
    const mark = t("iq.mark", {
      n: String(n),
      type: clientType(type)?.name[locale] ?? type,
      outcome: t(`iq.outcome.${outcome}`),
    });
    return outcome === 0 ? `${mark}. ${t("iq.late")}` : `${mark}.`;
  };
}
