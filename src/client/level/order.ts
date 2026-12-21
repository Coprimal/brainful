import type { Level, Manifest } from "../../core/level.ts";

// Play order, pure (no DOM, no i18n): the manifest's tracks in order, then any
// level file the manifest does not list (by ID), so none is ever hidden.

export function playOrder(
  manifest: Manifest,
  levels: ReadonlyMap<string, Level>,
): Level[] {
  const listed = manifest.tracks.flatMap((t) => t.levels);
  const rest = [...levels.keys()].filter((id) => !listed.includes(id)).sort();
  return [...listed, ...rest].flatMap((id) => levels.get(id) ?? []);
}

/** The level after `id` in play order; none for the last or an unknown ID. */
export function nextLevelId(
  manifest: Manifest,
  levels: ReadonlyMap<string, Level>,
  id: string,
): string | undefined {
  const order = playOrder(manifest, levels);
  const at = order.findIndex((l) => l.id === id);
  return at < 0 ? undefined : order[at + 1]?.id;
}
