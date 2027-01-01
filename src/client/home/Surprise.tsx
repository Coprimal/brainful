import type { Own, Site } from "../../core/site.ts";
import { RandomButton } from "../daily/RandomButton";
import { addMessages, useT } from "../i18n";
import { PIECE } from "../iq/shape.ts";
import { clientTypes } from "../types/registry.ts";
import "./modes.css";

addMessages({
  en: {
    "home.random": "Can't decide?",
    "home.randomText": "We pick a puzzle you have not solved yet.",
  },
  vi: {
    "home.random": "Chưa biết chơi màn nào?",
    "home.randomText": "Brainful chọn cho bạn một màn chưa giải.",
  },
});

/** Two known tiles and one nobody knows, held like cards. */
const [Left, Right] = [clientTypes.cubes?.art, clientTypes.bubble?.art];

/** A level at random: a banner of its own. */
export function Surprise({
  site,
  own,
}: {
  site: Site | undefined;
  own: Own | undefined;
}) {
  const t = useT();
  return (
    <section class="surprise">
      <svg
        class="surprise__pieces"
        viewBox="0 0 300 120"
        aria-hidden="true"
        focusable="false"
      >
        <path d={PIECE} transform="translate(60 48) rotate(-14) scale(0.72)" />
        <path d={PIECE} transform="translate(176 -22) rotate(18) scale(0.9)" />
      </svg>
      <span class="surprise__hand" aria-hidden="true">
        <span class="surprise__card">{Left && <Left size={52} />}</span>
        <span class="surprise__card">{Right && <Right size={52} />}</span>
        <span class="surprise__card surprise__card--any">?</span>
      </span>
      <div class="surprise__text">
        <h2 class="surprise__name">{t("home.random")}</h2>
        <p>{t("home.randomText")}</p>
      </div>
      <RandomButton site={site} own={own} variant="secondary" size="md" />
    </section>
  );
}
