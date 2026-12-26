import { BANDS, bandOf, bandRange } from "../../core/iq.ts";
import { useT } from "../i18n";
import { Brain } from "./Brain";
import "./iq.css";
import "./strings";

/**
 * The bands of a score, lowest first, each with a brain a fifth fuller than
 * the one before. That of `score` stands out: the others are then without
 * color, but under the pointer.
 */
export function Bands({ score }: { score?: number }) {
  const t = useT();
  const own = score === undefined ? undefined : bandOf(score);
  return (
    <ol class="iq-bands" aria-label={t("iq.bands")}>
      {BANDS.map(({ id }, i) => {
        const [low, high] = bandRange(i);
        return (
          <li
            key={id}
            class="iq-band"
            aria-current={id === own || undefined}
            data-other={(own !== undefined && id !== own) || undefined}
          >
            <Brain level={(100 * (i + 1)) / BANDS.length} />
            <strong>{t(`iq.band.${id}`)}</strong>
            <span class="note">
              {t("iq.bandRange", { low: String(low), high: String(high) })}
            </span>
            {id === own && <span class="iq-band__you">{t("iq.bandYou")}</span>}
          </li>
        );
      })}
    </ol>
  );
}
