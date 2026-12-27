import type { Level, LevelEntry } from "../core/level.ts";
import { allLevels, levels } from "./levels.ts";

// The published levels, for every request handler. The bundle answers for now;
// the functions are async and take `env` because generated levels will come
// from D1.

/** `effort`: of a hand-made level that has one, to rank it by (skill.ts). */
type Entry = LevelEntry & Pick<Level, "effort">;

type Catalogue = {
  /**
   * Every published level, without its board: the same array until something
   * is published, so the daily picks sort it only once.
   */
  all: readonly Entry[];
  byId: ReadonlyMap<string, Entry>;
  ofType: (type: string) => readonly Entry[];
};

const all: readonly Entry[] = allLevels.map(
  ({ id, type, difficulty, no, added, timeLimit, effort }) => ({
    id,
    type,
    difficulty,
    no,
    added,
    timeLimit,
    ...(effort === undefined ? {} : { effort }),
  }),
);
const types = new Map<string, Entry[]>();
for (const entry of all) {
  const ofType = types.get(entry.type) ?? [];
  ofType.push(entry);
  types.set(entry.type, ofType);
}
const bundled: Catalogue = {
  all,
  byId: new Map(all.map((entry) => [entry.id, entry])),
  ofType: (type) => types.get(type) ?? [],
};

/** A level from `levels/`: for the doors, which have no others. */
export const handMade = (id: string): Level | undefined => levels.get(id);

/** A published level with its board. */
export async function levelOf(
  _env: Env,
  id: string,
): Promise<Level | undefined> {
  return levels.get(id);
}

/** The published levels among `ids`, with their boards, in one call. */
export async function levelsOf(
  _env: Env,
  ids: readonly string[],
): Promise<Map<string, Level>> {
  return new Map(
    ids.flatMap((id) => {
      const level = levels.get(id);
      return level ? [[id, level] as const] : [];
    }),
  );
}

/** What is published, for lists, counts and picks. */
export async function catalogue(_env: Env): Promise<Catalogue> {
  return bundled;
}
