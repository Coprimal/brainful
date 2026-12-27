// `pnpm levels:stamp`: publishes the levels that have no number yet. Writes
// `no` (the next free one of the type) and `added` (today, UTC) into each file,
// once, and the `difficulty` its `effort` gives it when it has none; a stamped
// file is never touched. Then gives every level without a door the next one, at
// the end of src/core/door-order.json: a door that exists never changes. Run it
// on main after merging levels.
import { readFileSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";
import { utcDay } from "../src/core/day.ts";
import { nextDoors } from "./door-order.ts";
import { readLevelFiles, stamp } from "./level-files.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DOORS = fileURLToPath(
  new URL("../src/core/door-order.json", import.meta.url),
);

const files = readLevelFiles(ROOT);
const half = files.filter(
  ({ file }) => (file.no === undefined) !== (file.added === undefined),
);
if (half.length > 0) {
  for (const { path } of half) {
    console.error(`${relative(ROOT, path)}: has only one of no and added`);
  }
  process.exit(1);
}

const stamped = new Map(
  stamp(
    files.map((f) => f.file),
    utcDay(Date.now()),
  ).map((level) => [level.id, level]),
);
let count = 0;
for (const { path, file } of files) {
  const level = stamped.get(file.id);
  if (file.no !== undefined || level === undefined) continue;
  const raw: Record<string, unknown> = JSON.parse(readFileSync(path, "utf8"));
  // The usual key order: `type`, `difficulty`, `no`, and `added` after `credit`.
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    out[key] = value;
    if (key === "type" && raw.difficulty === undefined) {
      out.difficulty = level.difficulty;
      out.no = level.no;
    }
    if (key === "difficulty") out.no = level.no;
    if (key === "credit") out.added = level.added;
  }
  writeFileSync(path, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`${relative(ROOT, path)}: #${level.no}, ${level.added}`);
  count++;
}
console.log(`levels:stamp: ${count} level(s) stamped`);

const order: string[] = JSON.parse(readFileSync(DOORS, "utf8"));
const added = nextDoors(order, [...stamped.values()]);
if (added.length > 0) {
  writeFileSync(DOORS, `${JSON.stringify([...order, ...added], null, 2)}\n`);
}
console.log(`levels:stamp: ${added.length} door(s) added`);
