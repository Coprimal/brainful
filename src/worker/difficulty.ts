import { levelType } from "../core/registry.ts";
import { fitLevels } from "../core/skill.ts";
import { notFound } from "./api.ts";
import { catalogue } from "./catalogue.ts";
import { shared } from "./leaderboard.ts";

// The living difficulty: how hard each official level is, worked out from the
// totals of its starts and solves (`fitLevels`). All types are fitted at once,
// by the first request after an hour, and `level_fits` keeps the result.

const HOUR = 3_600_000;

type Fitted = { id: string; d: number; n: number };

/** The kept levels of a type; none before its first fit. */
function parsed(fit: string | undefined): Fitted[] {
  try {
    const levels = JSON.parse(fit ?? "[]");
    return Array.isArray(levels) ? levels : [];
  } catch {
    return []; // the browser then goes by its own guesses
  }
}

/**
 * Fits the levels of every type and keeps them. Not in the statistics' budget
 * of writes (`spend`): one row per type, at most once an hour.
 */
async function refit(env: Env, now: number): Promise<Map<string, Fitted[]>> {
  const { results } = await env.DB.prepare(
    `SELECT level_id AS id, sum(starts) AS starts, sum(solves) AS solves
     FROM level_counts GROUP BY level_id`,
  ).all<{ id: string; starts: number; solves: number }>();
  const { all } = await catalogue(env);
  const found = fitLevels(all, results);
  const types = new Map<string, Fitted[]>();
  for (const { id, type } of all) {
    const { d, n } = found.get(id) ?? { d: 0, n: 0 };
    const ofType = types.get(type) ?? [];
    ofType.push({ id, d: Math.round(d * 1000) / 1000, n });
    types.set(type, ofType);
  }
  const keep = env.DB.prepare(
    "INSERT OR REPLACE INTO level_fits VALUES (?, ?, ?)",
  );
  await env.DB.batch(
    [...types].map(([type, fit]) => keep.bind(type, now, JSON.stringify(fit))),
  );
  return types;
}

/**
 * `GET /api/difficulty?type=` → `{ levels }`, each `{ id, d, n }`: how hard the
 * level is (0 is the middle, more is harder) and how many starts tell so.
 */
export async function difficulty(
  request: Request,
  env: Env,
): Promise<Response> {
  const type = new URL(request.url).searchParams.get("type");
  if (type === null || !levelType(type)) return notFound();
  return shared(
    request,
    async () => {
      const { results } = await env.DB.prepare(
        "SELECT type, at, fit FROM level_fits WHERE type IN ('', ?)",
      )
        .bind(type)
        .all<{ type: string; at: number; fit: string }>();
      const clock = results.find((row) => row.type === "");
      const now = Date.now();
      if (clock && now - clock.at >= HOUR) {
        // Only one of the requests that come together gets to fit. Should it
        // fail, the old fit simply serves for another hour.
        const { meta } = await env.DB.prepare(
          "UPDATE level_fits SET at = ? WHERE type = '' AND at = ?",
        )
          .bind(now, clock.at)
          .run();
        if (meta.changes === 1) {
          return { levels: (await refit(env, now)).get(type) ?? [] };
        }
      }
      return { levels: parsed(results.find((row) => row.type === type)?.fit) };
    },
    { type },
  );
}
