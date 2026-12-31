import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import {
  insertLevel,
  type LevelRow,
  publish,
  refresh,
  type Statement,
} from "../../src/core/level-rows.ts";

// The real clock, because `publish` asks the database for its day. Each case
// has a type of its own: nothing can delete a published level between them.

const FROZEN = /a published level never changes/;
const PAST = "2026-01-02";

const row = (type: string, no: number, more = {}): LevelRow => ({
  id: `gen-${type}-${no}`,
  type,
  no,
  difficulty: "medium",
  effort: no,
  guess: 0.25,
  key: `key-${no}`,
  level: { credit: { name: "Brainful" }, data: { no } },
  ...more,
});

const run = (statements: Statement[]) =>
  env.DB.batch(
    statements.map(({ sql, params }) => env.DB.prepare(sql).bind(...params)),
  );
const raw = (sql: string, ...params: string[]) => run([{ sql, params }]);

const levelsOf = async (type: string) =>
  (
    await env.DB.prepare("SELECT * FROM levels WHERE type = ? ORDER BY no")
      .bind(type)
      .all<{ id: string; no: number; added: string | null }>()
  ).results;
const listOf = (type: string) =>
  env.DB.prepare("SELECT * FROM level_lists WHERE type = ?")
    .bind(type)
    .first<{ rev: number; list: string; reserve: number; noticed: string }>();

/** Number 101 published on a past day, 102 in reserve. */
async function seed(type: string) {
  await run([row(type, 101), row(type, 102)].map(insertLevel));
  await raw(
    "UPDATE levels SET added = ? WHERE id = ?",
    PAST,
    `gen-${type}-101`,
  );
  return levelsOf(type);
}

it("never changes, deletes or replaces a published level", async () => {
  const before = await seed("frozen");
  const { id, no, key } = row("frozen", 101);
  for (const set of [
    "difficulty = 'easy'",
    "no = 900",
    "added = '2026-01-03'",
    "added = NULL",
    "level = '{}'",
  ]) {
    await expect(
      raw(`UPDATE levels SET ${set} WHERE id = ?`, id),
      set,
    ).rejects.toThrow(FROZEN);
  }
  await expect(raw("DELETE FROM levels WHERE id = ?", id)).rejects.toThrow(
    FROZEN,
  );
  for (const same of [{ id }, { no }, { key }]) {
    const { sql, params } = insertLevel(row("frozen", 103, same));
    await expect(
      raw(sql.replace("INSERT", "INSERT OR REPLACE"), ...params),
      JSON.stringify(same),
    ).rejects.toThrow(FROZEN);
  }
  expect(await levelsOf("frozen")).toEqual(before);

  await raw("DELETE FROM levels WHERE id = ?", "gen-frozen-102");
  expect(await levelsOf("frozen")).toEqual([before[0]]);
});

it("never moves a reserve level onto a published one", async () => {
  const before = await seed("moved");
  await expect(
    raw("UPDATE OR REPLACE levels SET no = 101 WHERE id = ?", "gen-moved-102"),
  ).rejects.toThrow(FROZEN);
  expect(await levelsOf("moved")).toEqual(before);
});

it("publishes the next levels once a day, with the list and version", async () => {
  const type = "released";
  await run([
    ...[
      row(type, 104),
      row(type, 103),
      row(type, 102, { difficulty: "easy" }),
      row(type, 101, { difficulty: "hard", timeLimit: 90 }),
    ].map(insertLevel),
    ...refresh(type),
  ]);
  await raw("UPDATE level_lists SET noticed = ? WHERE type = ?", PAST, type);
  const stored = async () => ({
    levels: await levelsOf(type),
    list: await listOf(type),
    version: (await listOf(""))?.rev ?? 0,
  });
  const before = await stored();

  await run(publish(type, PAST, 2));
  expect(await stored()).toEqual(before);

  const today =
    (await env.DB.prepare("SELECT date('now') AS day").first<string>("day")) ??
    "";
  await run(publish(type, today, 2));
  const after = await stored();
  expect(after.levels.map((l) => l.added)).toEqual([today, today, null, null]);
  expect(after.version).toBe(before.version + 1);
  expect(after.list).toMatchObject({
    rev: after.version,
    reserve: 2,
    noticed: PAST,
  });
  const entry = { type, added: today, guess: 0.25 };
  expect(JSON.parse(after.list?.list ?? "")).toEqual([
    { ...entry, id: `gen-${type}-102`, no: 102, difficulty: "easy" },
    {
      ...entry,
      id: `gen-${type}-101`,
      no: 101,
      difficulty: "hard",
      timeLimit: 90,
    },
  ]);

  await run(publish(type, today, 2));
  expect(await stored()).toEqual(after);
});

it("takes a super hard level, but never one with a time limit", async () => {
  const type = "superhard";
  const difficulty = "superhard";
  await run([insertLevel(row(type, 101, { difficulty }))]);
  await expect(
    run([insertLevel(row(type, 102, { difficulty, timeLimit: 60 }))]),
  ).rejects.toThrow(/CHECK constraint failed: difficulty <> 'superhard'/);
  expect(await levelsOf(type)).toMatchObject([
    { no: 101, difficulty, time_limit: null },
  ]);
});

it("lists a type's super hard levels after its hard ones", async () => {
  const type = "ordered";
  // The harder, the lower its number, so an order by number would show.
  const bands = ["superhard", "hard", "medium", "easy"];
  await run(
    bands.map((difficulty, i) =>
      insertLevel(row(type, 101 + i, { difficulty })),
    ),
  );
  await raw("UPDATE levels SET added = ? WHERE type = ?", PAST, type);
  await run(refresh(type));
  const list: LevelRow[] = JSON.parse((await listOf(type))?.list ?? "");
  expect(list.map((l) => l.difficulty)).toEqual([...bands].reverse());
});

it("loads a level only once, also when it is published by then", async () => {
  const before = await seed("again");
  await run([row("again", 101), row("again", 102)].map(insertLevel));
  expect(await levelsOf("again")).toEqual(before);
});
