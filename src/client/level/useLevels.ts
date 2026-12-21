import { useEffect, useState } from "preact/hooks";
import type { LevelEntry } from "../../core/level.ts";
import { allLevels } from "./data.ts";

/** Kept for the visit, so coming back to a page shows it at once. */
let loaded: LevelEntry[] | undefined;

/** Every level; `levels` is undefined until they are here. */
export function useLevels(): {
  levels: readonly LevelEntry[] | undefined;
  failed: boolean;
  retry(): void;
} {
  const [levels, setLevels] = useState(loaded);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    allLevels().then(
      (all) => {
        loaded = all;
        setLevels(all);
      },
      () => setFailed(true),
    );
  };
  useEffect(() => {
    if (!levels) load();
  }, []);
  return { levels, failed, retry: load };
}
