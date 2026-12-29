import type { ComponentChildren } from "preact";
import { addMessages, useT } from "../i18n";
import "./goal.css";

// A board to make look like a picture: the picture at the board's left where
// there is room, above it on phones.

addMessages({
  en: { "goal.name": "Goal" },
  vi: { "goal.name": "Đích" },
});

export function WithGoal({
  alt,
  width,
  picture,
  children,
}: {
  /** The picture in words. */
  alt: string;
  /** Of the picture, in px. */
  width: number;
  picture: ComponentChildren;
  children: ComponentChildren;
}) {
  const t = useT();
  return (
    <div class="with-goal">
      <figure
        class="with-goal__goal"
        role="img"
        aria-label={`${t("goal.name")}: ${alt}`}
        dir="auto"
      >
        <figcaption>{t("goal.name")}</figcaption>
        <span style={{ width: `${width}px` }}>{picture}</span>
      </figure>
      {children}
    </div>
  );
}
