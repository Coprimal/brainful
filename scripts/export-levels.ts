// `pnpm levels:export <file>`: a backup of the generated levels, every row of
// the `levels` table with every column, as a JSON array. They are in no other
// place, and never in git. Local by default (local-db.ts), `--remote
// <database-id>` for one at Cloudflare.
import { lstatSync, readlinkSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { DATABASE_ID, withDb } from "./level-db.ts";
import { ROOT } from "./local-db.ts";

const USAGE = `Usage:
  pnpm levels:export <file> [--remote <database-id>]`;

function usageError(msg: string): never {
  console.error(`levels:export: ${msg}\n\n${USAGE}`);
  process.exit(2);
}

function options() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { remote: { type: "string" } },
    });
    if (positionals.length !== 1) throw new Error("expected one file");
    if (values.remote !== undefined && !DATABASE_ID.test(values.remote)) {
      throw new Error("--remote takes the ID of a database (a UUID)");
    }
    return { file: resolve(positionals[0]), remote: values.remote };
  } catch (e) {
    return usageError((e as Error).message);
  }
}

/** The file's real path, so that no link leads into the repository. */
function outsideGit(file: string): string {
  const path = join(realpathSync.native(dirname(file)), basename(file));
  // The file may be a link itself, also to one that is not there yet.
  if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) {
    return outsideGit(resolve(dirname(path), readlinkSync(path)));
  }
  if (path.startsWith(realpathSync.native(ROOT) + sep)) {
    throw new Error("the file must be outside the repository");
  }
  return path;
}

async function exportLevels(): Promise<void> {
  const { file, remote } = options();
  const path = outsideGit(file);
  await withDb(remote, async (db) => {
    const types = await db.rows<{ type: string }>(
      "SELECT DISTINCT type FROM levels ORDER BY type",
    );
    const levels: { added: string | null }[] = [];
    // One type at a time: an answer from Cloudflare has a size limit.
    for (const { type } of types) {
      levels.push(
        ...(await db.rows<{ added: string | null }>(
          "SELECT * FROM levels WHERE type = ?1 ORDER BY no",
          type,
        )),
      );
    }
    writeFileSync(path, `${JSON.stringify(levels, null, 2)}\n`);
    const published = levels.filter((level) => level.added !== null).length;
    console.log(
      `levels:export: ${levels.length} levels, ${published} published`,
    );
  });
}

await exportLevels().catch((e: unknown) => {
  console.error(`levels:export: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
