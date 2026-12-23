import { useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import type { Badge } from "../../core/economy/badges.ts";
import { addMessages, useLocale, useT } from "../i18n";
import { useModal } from "../modal";
import { clientType } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { isBoardPage } from "../ui/SiteNav";
import { Medal, MedalColors } from "./Medal";
import { SHAPES } from "./shapes";
import { hasPending, isBoardDone, onPending, takePending } from "./unlock.ts";
import "./party.css";

addMessages({
  en: {
    "party.one": "New badge unlocked!",
    "party.many": "{n} new badges unlocked!",
    "party.close": "Yay!",
    "party.all": "All badges",
  },
  vi: {
    "party.one": "Mở khóa huy hiệu mới!",
    "party.many": "Mở khóa {n} huy hiệu mới!",
    "party.close": "Tuyệt vời!",
    "party.all": "Mọi huy hiệu",
  },
});

/** How often to look whether the way is free, while a badge waits. */
const RETRY_MS = 300;

/** Puzzle-colored bits that fly out once the last piece is in. */
const BITS = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * 2 * Math.PI;
  const far = 130 + ((i * 37) % 90);
  return {
    color: ["coral", "sun", "mint", "sky"][i % 4],
    x: Math.round(Math.cos(angle) * far),
    y: Math.round(Math.sin(angle) * far),
    turn: ((i * 53) % 360) - 180,
  };
});

/** Full screen, when badges are unlocked: all of one moment at once. */
export function BadgeParty() {
  const location = useLocation();
  const { path } = location;
  const board = isBoardPage(location);
  const [party, setParty] = useState<{ badges: Badge[]; path: string }>();
  const [waiting, setWaiting] = useState(hasPending);
  useEffect(() => onPending(() => setWaiting(true)), []);

  // Leaving the page (the browser's Back) ends the party with it.
  const open = party?.path === path;
  useEffect(() => {
    if (open || !waiting) return;
    const start = () => {
      const playing = board && !isBoardDone();
      if (playing || document.querySelector("[aria-modal]")) return;
      setParty({ badges: takePending(), path });
      setWaiting(false);
    };
    start();
    const timer = setInterval(start, RETRY_MS);
    return () => clearInterval(timer);
  }, [open, waiting, path, board]);

  if (!party || !open) return null;
  return (
    <PartyDialog badges={party.badges} onClose={() => setParty(undefined)} />
  );
}

function PartyDialog({
  badges,
  onClose,
}: {
  badges: Badge[];
  onClose(): void;
}) {
  const t = useT();
  const locale = useLocale();
  const { route } = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  const toProfile = useRef(false);
  const close = useModal(ref, () => {
    onClose();
    if (toProfile.current) route("/profile");
  });
  const one = badges.length === 1;
  return (
    <div class="backdrop party-backdrop">
      <button
        type="button"
        class="backdrop__bg"
        tabIndex={-1}
        aria-hidden="true"
        onClick={close}
      />
      <div
        ref={ref}
        class="party"
        role="dialog"
        aria-modal="true"
        aria-labelledby="party-title"
        tabIndex={-1}
      >
        <MedalColors />
        <h2 id="party-title" class="party__title">
          {t(one ? "party.one" : "party.many", { n: String(badges.length) })}
        </h2>
        <div class="party__stage">
          <ul class="party__medals" data-one={one || undefined}>
            {badges.map((badge, i) => {
              const type = badge.type ? clientType(badge.type) : undefined;
              return (
                <li
                  key={badge.id}
                  class="party__item"
                  style={{ "--i": Math.min(i, 8) }}
                >
                  <Medal
                    shape={type?.medal ?? SHAPES[badge.icon]}
                    share={1}
                    number={badge.goal > 1 ? badge.goal : undefined}
                    assemble
                  />
                  <span class="party__name">
                    {type && `${type.name[locale]}: `}
                    {badge.name[locale]}
                  </span>
                </li>
              );
            })}
          </ul>
          <span class="party__bits" aria-hidden="true">
            {BITS.map(({ color, x, y, turn }) => (
              <i
                key={`${x},${y}`}
                style={{
                  "--x": `${x}px`,
                  "--y": `${y}px`,
                  "--turn": `${turn}deg`,
                  background: `var(--${color})`,
                }}
              />
            ))}
          </span>
        </div>
        <div class="party__actions">
          <Button onClick={close}>{t("party.close")}</Button>
          <Button
            variant="ghost"
            onClick={() => {
              toProfile.current = true;
              close();
            }}
          >
            {t("party.all")}
          </Button>
        </div>
      </div>
    </div>
  );
}
