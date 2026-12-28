import type { Level, LevelEntry } from "../core/level.ts";
import { isGenerated, LEVEL_ID } from "../core/level-id.ts";
import { json, logError, NO_STORE } from "./api.ts";
import { allLevels, levels } from "./levels.ts";

// The published levels, for every request handler: the hand-made ones from the
// bundle, and the generated ones from D1 (migrations/0016_levels.sql). There, a
// level without `added` waits in the reserve and must not show anywhere.

/** `effort`: of a hand-made level that has one, to rank it by (skill.ts). */
type Entry = LevelEntry & Pick<Level, "effort">;

type Catalogue = {
  /** Rises with every load and release; a restored database lowers it. */
  version: number;
  /**
   * Every published level, without its board: the same array until the
   * version changes, so the daily picks sort it only once.
   */
  all: readonly Entry[];
  byId: ReadonlyMap<string, Entry>;
  ofType: (type: string) => readonly Entry[];
  /** How many levels wait in the reserve, for each type that has a list. */
  reserve: ReadonlyMap<string, number>;
};

const handMadeEntries: readonly Entry[] = allLevels.map(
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

/** A type's row in `level_lists`; the one of the type '' has the version. */
type ListRow = { type: string; rev: number; list: string; reserve: number };

function build(version: number, rows: readonly ListRow[]): Catalogue {
  const all = [...handMadeEntries];
  const reserve = new Map<string, number>();
  for (const row of rows) {
    if (row.type === "") continue;
    for (const entry of JSON.parse(row.list) as Entry[]) all.push(entry);
    reserve.set(row.type, row.reserve);
  }
  const types = new Map<string, Entry[]>();
  for (const entry of all) {
    const ofType = types.get(entry.type);
    if (ofType) ofType.push(entry);
    else types.set(entry.type, [entry]);
  }
  return {
    version,
    all,
    byId: new Map(all.map((entry) => [entry.id, entry])),
    ofType: (type) => types.get(type) ?? [],
    reserve,
  };
}

// What this isolate holds between requests. Plain data only: a request must
// not wait for a promise of another one.
let held: { read: number; catalogue: Catalogue } | undefined;
let reads = 0;

/** Reads all lists in one statement, so that they fit their version. */
async function readLists(env: Env): Promise<Catalogue> {
  const read = ++reads;
  const { results } = await env.DB.prepare(
    "SELECT type, rev, list, reserve FROM level_lists ORDER BY type",
  ).all<ListRow>();
  // Another request read later and was faster. Not told by the version, which
  // a restore lowers.
  if (held && held.read > read) return held.catalogue;
  const version = results.find((row) => row.type === "")?.rev;
  if (version === undefined) throw new Error("level_lists has no version");
  const catalogue =
    held?.catalogue.version === version
      ? held.catalogue
      : build(version, results);
  held = { read, catalogue };
  return catalogue;
}

/** What is published, for lists, counts and picks. */
export async function catalogue(env: Env): Promise<Catalogue> {
  try {
    if (!held) return await readLists(env);
    const version = await env.DB.prepare(
      "SELECT rev FROM level_lists WHERE type = ''",
    ).first<number>("rev");
    return version === held.catalogue.version
      ? held.catalogue
      : await readLists(env);
  } catch (e) {
    // Never the hand-made levels alone: a pick from them would be a wrong one.
    if (!held) throw e;
    logError(e);
    return held.catalogue;
  }
}

/** A level from `levels/`: for the doors, which have no others. */
export const handMade = (id: string): Level | undefined => levels.get(id);

type BoardRow = Pick<
  Level,
  "id" | "type" | "no" | "difficulty" | "effort" | "added"
> & { time_limit: number | null; level: string };

const BOARDS = `SELECT id, type, no, difficulty, effort, added, time_limit, level
  FROM levels WHERE added IS NOT NULL`;

const toLevel = ({ time_limit, level, ...row }: BoardRow): Level => ({
  ...row,
  ...(time_limit === null ? {} : { timeLimit: time_limit }),
  ...(JSON.parse(level) as Pick<Level, "prompt" | "credit" | "data">),
});

/** A published level with its board. */
export async function levelOf(
  env: Env,
  id: string,
): Promise<Level | undefined> {
  if (!isGenerated(id)) return levels.get(id);
  const row = await env.DB.prepare(`${BOARDS} AND id = ?`)
    .bind(id)
    .first<BoardRow>();
  return row ? toLevel(row) : undefined;
}

/** The published levels among `ids`, with their boards, in one call. */
export async function levelsOf(
  env: Env,
  ids: readonly string[],
): Promise<Map<string, Level>> {
  const found = new Map<string, Level>();
  for (const id of ids) {
    const level = isGenerated(id) ? undefined : levels.get(id);
    if (level) found.set(id, level);
  }
  const generated = ids.filter(isGenerated);
  if (generated.length === 0) return found;
  const { results } = await env.DB.prepare(
    `${BOARDS} AND id IN (SELECT value FROM json_each(?))`,
  )
    .bind(JSON.stringify(generated))
    .all<BoardRow>();
  for (const row of results) found.set(row.id, toLevel(row));
  return found;
}

/** A browser keeps a list this long at most, in seconds. */
const LIST_AGE = 300;
const DAY_SECONDS = 86_400;

/**
 * `GET /api/levels?type=` → `{ version, levels }`: the published generated
 * levels without their boards, of all types when none is asked for. The
 * hand-made ones are static files. No browser keeps the list past its UTC day:
 * the next day's picks may need a level released after it was read.
 */
export async function listLevels(
  request: Request,
  env: Env,
): Promise<Response> {
  // Taken before the read, which may end on the next day.
  const now = Date.now() / 1000;
  const type = new URL(request.url).searchParams.get("type");
  const { version, all, ofType } = await catalogue(env);
  const levels = (type === null ? all : ofType(type)).filter((entry) =>
    isGenerated(entry.id),
  );
  const maxAge = Math.min(
    LIST_AGE,
    Math.floor(DAY_SECONDS - (now % DAY_SECONDS)),
  );
  return json({ version, levels }, 200, {
    "Cache-Control": `private, max-age=${maxAge}`,
  });
}

/** `GET /api/levels/:id` → `{ level }`: a published generated level. */
export async function getLevel(env: Env, id: string): Promise<Response> {
  const level =
    LEVEL_ID.test(id) && isGenerated(id) ? await levelOf(env, id) : undefined;
  return level
    ? json({ level }, 200, { "Cache-Control": "private, max-age=3600" })
    : // A reserve level may be published soon.
      json({ error: "not-found" }, 404, NO_STORE);
}
