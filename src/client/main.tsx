import { render } from "preact";
import { startSession } from "./account/start.ts";
import { isNoAdmin } from "./admin.ts";
import { App } from "./app";
import { celebrate, watchBadges } from "./badges/unlock.ts";
import { countVisit } from "./count.ts";
import { copyPlain, startLanguage } from "./i18n";
import { allLevels } from "./level/data.ts";
import { account, game } from "./store/game.ts";
import { startPrefs } from "./store/prefs.ts";
import { clientTypes } from "./types/registry.ts";
import { startTips } from "./ui/tip.ts";
import "./styles/tokens.css";
import "./styles/motion.css";
import "./styles/themes.css";

startPrefs();
startTips();
document.addEventListener("copy", copyPlain);
const root = document.getElementById("app");
// Never with `await`: what it loads may import this very file.
startLanguage().then(() => {
  if (root) render(<App />, root);
  countVisit();
  // After the account's own news: what it brings in was unlocked before.
  startSession().finally(() =>
    watchBadges({
      game,
      player: () => account.me()?.id,
      admin: () => !isNoAdmin(),
      levels: allLevels,
      types: Object.keys(clientTypes),
      now: Date.now,
      hidden: () => document.hidden,
      show: celebrate,
    }),
  );
});
