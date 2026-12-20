import { Level, Manifest } from "../src/core/level.ts";
import manifestJson from "./manifest.json";

export const manifest: Manifest = Manifest.parse(manifestJson);

// "./*/*.json" matches only the per-type folders, never manifest.json.
const files = import.meta.glob<unknown>("./*/*.json", {
  eager: true,
  import: "default",
});

/** Every level file, keyed by its ID. */
export const levels: ReadonlyMap<string, Level> = new Map(
  Object.values(files).map((raw) => {
    const level = Level.parse(raw);
    return [level.id, level];
  }),
);
