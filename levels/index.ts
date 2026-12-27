import { Level, LevelSource } from "../src/core/level.ts";

// Every published level, whole, for the worker. The client never imports this:
// it fetches /data/*.json (scripts/level-data.ts), so a page never carries
// every board.
const files = import.meta.glob<unknown>("./*/*.json", {
  eager: true,
  import: "default",
});

/** Every stamped level, keyed by its ID. */
export const levels: ReadonlyMap<string, Level> = new Map(
  Object.values(files)
    .map((raw) => LevelSource.parse(raw))
    .filter((file) => file.no !== undefined)
    .map((file) => [file.id, Level.parse(file)]),
);
