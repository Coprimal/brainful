// The database with the generated levels, for the scripts that load and export
// them: the local one (local-db.ts) or one at Cloudflare, behind the same calls.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Statement } from "../src/core/level-rows.ts";
import { withLocalDb } from "./local-db.ts";

/** The ID of a database at Cloudflare: a UUID. */
export const DATABASE_ID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

export type Db = {
  /** Runs the statements as one batch, and gives each one's rows. */
  run: (statements: Statement[]) => Promise<unknown[][]>;
  rows: <T>(sql: string, ...params: string[]) => Promise<T[]>;
};

/** One batch on a database at Cloudflare, through its official CLI. */
async function runRemote(id: string, statements: Statement[]) {
  const args = ["d1", "query", id, "--batch", JSON.stringify(statements)];
  const { stdout } = await promisify(execFile)("cloudflare", args, {
    maxBuffer: 1024 ** 3,
  }).catch((e) => {
    // Not its message, which repeats the whole batch.
    throw new Error(`cloudflare d1 query: ${e.stderr?.trim() || e.code}`);
  });
  const answer = JSON.parse(stdout);
  const results: { success: boolean; results?: unknown[] }[] = Array.isArray(
    answer,
  )
    ? answer
    : answer.result;
  if (
    results?.length !== statements.length ||
    !results.every((r) => r.success)
  ) {
    throw new Error("cloudflare d1 query: not every statement succeeded");
  }
  return results.map((r) => r.results ?? []);
}

/** Opens the local database, or the one at Cloudflare with the ID `remote`. */
export async function withDb(
  remote: string | undefined,
  use: (db: Db) => Promise<void>,
): Promise<void> {
  const open = (run: Db["run"]) =>
    use({
      run,
      rows: async <T>(sql: string, ...params: string[]) =>
        (await run([{ sql, params }]))[0] as T[],
    });
  if (remote !== undefined) return open((batch) => runRemote(remote, batch));
  return withLocalDb((db) =>
    open(async (batch) => {
      const found = await db.batch(
        batch.map(({ sql, params }) => db.prepare(sql).bind(...params)),
      );
      return found.map((r) => r.results);
    }),
  );
}
