import { utcDay } from "../../core/day.ts";
import { freezeDays, streakOf } from "../../core/economy/streak.ts";
import { addMessages, useT } from "../i18n";
import { type GameState, useGame, useMe } from "../store/game.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { openSignIn } from "./SignIn";

addMessages({
  en: {
    "player.profile": "Profile",
    "player.stars": "{n} stars",
    "player.streak": "{n}-day streak",
  },
  vi: {
    "player.profile": "Hồ sơ",
    "player.stars": "{n} sao",
    "player.streak": "Chuỗi {n} ngày",
  },
});

/** The streak as of now. */
export const streakNow = ({ daySolves, ledger }: GameState) =>
  streakOf(Object.keys(daySolves), freezeDays(ledger), utcDay(Date.now()));

/** The top bar's stars and streak, once there are any, and who is playing. */
export function PlayerBar() {
  const t = useT();
  const me = useMe();
  const game = useGame();
  const { current } = streakNow(game);
  const stars = String(game.balance);
  const streak = String(current);
  return (
    <div class="player">
      {(me || game.ledger.length > 0) && (
        <a class="player__link" href="/profile">
          {game.ledger.length > 0 && (
            <span class="player__stat">
              <Icon
                name="star"
                size={16}
                filled
                class="stat__star"
                title={t("player.stars", { n: stars })}
              />
              <span aria-hidden="true">{stars}</span>
            </span>
          )}
          {current > 0 && (
            <span class="player__stat">
              <Icon
                name="flame"
                size={16}
                filled
                class="stat__flame"
                title={t("player.streak", { n: streak })}
              />
              <span aria-hidden="true">{streak}</span>
            </span>
          )}
          {me && (
            <span class="player__avatar" aria-hidden="true">
              {[...me.nickname][0]?.toUpperCase()}
            </span>
          )}
          <span class="sr-only">
            {t("player.profile")} {me?.nickname}
          </span>
        </a>
      )}
      {!me && (
        <Button
          variant="secondary"
          size="sm"
          icon="user"
          class="player__sign-in"
          onClick={openSignIn}
        >
          <span>{t("signIn.button")}</span>
        </Button>
      )}
    </div>
  );
}
