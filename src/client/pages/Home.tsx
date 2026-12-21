import { useEffect, useState } from "preact/hooks";
import type { LevelEntry } from "../../core/level.ts";
import { useT } from "../i18n";
import { typeLevels } from "../level/data.ts";
import { LevelCards, ListSkeleton, LoadFailed } from "../level/LevelList";
import { clientTypes } from "../types/registry.ts";

/** Newest type first: the registry lists types in the order they were added. */
const TYPES = Object.keys(clientTypes).reverse();

/** Kept for the visit, so coming back to Home shows the list at once. */
let loaded: LevelEntry[] | undefined;

async function loadLevels(): Promise<LevelEntry[]> {
  loaded = (await Promise.all(TYPES.map(typeLevels))).flat();
  return loaded;
}

/** The level list, newest type first. */
export function Home() {
  const t = useT();
  const [levels, setLevels] = useState(loaded);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    loadLevels().then(setLevels, () => setFailed(true));
  };
  useEffect(() => {
    if (!levels) load();
  }, []);
  return (
    <section class="page-body home">
      <header class="home__hero">
        <img class="home__logo" src="/logo.png" alt="" width="40" height="40" />
        <h1 class="home__tagline">{t("app.tagline")}</h1>
      </header>
      {!levels && !failed && <ListSkeleton count={TYPES.length} />}
      {failed && <LoadFailed onRetry={load} />}
      {levels && <LevelCards levels={levels} />}
      <a class="home__more" href="/styleguide">
        {t("nav.styleguide")}
      </a>
    </section>
  );
}
