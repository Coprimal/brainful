// The last step of `pnpm try:setup`: publishes the first example levels of the
// try-out database. Besides the tests, only this publishes without `publish`
// (level-rows.ts), which takes no other day than today.
import { existsSync, realpathSync } from "node:fs";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
} from "node:path";
import { addDays, utcDay } from "../src/core/day.ts";
import { refresh } from "../src/core/level-rows.ts";
import { withDb } from "./level-db.ts";
import { ROOT } from "./local-db.ts";

// Before any database is opened (the imports open none): never the usual one,
// where a published example level would stay for good.
const state = process.env.BRAINFUL_STATE;
if (!state?.trim() || isInside(join(ROOT, ".cloudflare/state"), state)) {
  console.error(
    "try:setup: BRAINFUL_STATE must name a folder outside .cloudflare/state",
  );
  process.exit(1);
}

/** The real path, also of a folder that is not there yet. */
function real(path: string): string {
  // `native` also gives the case on disk: .cloudflare/STATE is the same folder.
  return existsSync(path)
    ? realpathSync.native(path)
    : join(real(dirname(path)), basename(path));
}

function isInside(folder: string, path: string): boolean {
  const way = relative(real(resolve(folder)), real(resolve(path)));
  return way.split("/")[0] !== ".." && !isAbsolute(way);
}

/** Levels of each type that are out; the others stay in the reserve. */
const COUNT = 3;

// Not today: a type opens its reserve at most once a UTC day, so a player could
// not see that happen before tomorrow.
const day = addDays(utcDay(Date.now()), -1);

await withDb(undefined, async (db) => {
  const types = await db.rows<{ type: string }>(
    "SELECT DISTINCT type FROM levels ORDER BY type",
  );
  await db.run([
    {
      // Counted over all levels of the type, so a second run adds none.
      sql: `UPDATE levels SET added = ?1
WHERE added IS NULL AND (
  SELECT count(*) FROM levels AS l
  WHERE l.type = levels.type AND l.no < levels.no
) < CAST(?2 AS INTEGER)`,
      params: [day, String(COUNT)],
    },
    ...types.flatMap(({ type }) => refresh(type)),
  ]);
  const counts = await db.rows<{ type: string; out: number; left: number }>(
    `SELECT type, count(CASE WHEN added = ?1 THEN 1 END) AS out,
  count(*) - count(added) AS left
FROM levels GROUP BY type ORDER BY type`,
    day,
  );
  for (const { type, out, left } of counts) {
    console.log(`${type}: ${out} published as of ${day}, ${left} in reserve`);
  }
});
