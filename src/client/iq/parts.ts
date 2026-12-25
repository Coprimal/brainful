import type { ComponentType } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { LevelType } from "../../core/registry.ts";
import { clientType, type ViewProps } from "../types/registry";

/** What a puzzle is played with: its type's board and rules. */
export type Parts = {
  View: ComponentType<ViewProps>;
  verify: LevelType["verify"];
};

/** The types loaded so far: their boards stand in the first frame. */
const loaded = new Map<string, Parts>();

async function load(type: string): Promise<void> {
  const [{ levelType }, view] = await Promise.all([
    import("../../core/registry.ts"),
    clientType(type)?.view(),
  ]);
  const core = levelType(type);
  if (!core || !view) throw new Error(`${type}: not in this version`);
  loaded.set(type, { View: view.default, verify: core.verify });
}

/** The ready card calls it to load them ahead, the shell to have them. */
export function useParts(type: string) {
  const [, setLoads] = useState(0);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (loaded.has(type)) return;
    let live = true;
    setFailed(false);
    load(type).then(
      () => live && setLoads((n) => n + 1),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [type, tries]);
  return {
    parts: loaded.get(type),
    failed,
    /** A page older than the site finds its files, or the type, never again. */
    retry: () => (tries === 0 ? setTries(1) : location.reload()),
  };
}
