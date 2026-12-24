import { z } from "zod";
import { isCreationId, REPORT_REASONS } from "../core/creation.ts";
import { isAdmin } from "./admin.ts";
import { json, NO_STORE, parseBody } from "./api.ts";

// What the admin does about players' levels. Reports never hide a level by
// themselves. A level its author has withdrawn is never listed nor changed.

const answer = (body: unknown, status = 200) => json(body, status, NO_STORE);
const refuse = (error: string, status: number) => answer({ error }, status);

const MAX_LISTED = 100;

/**
 * `GET /api/admin/reports` → `{ open, removed }`: published levels with open
 * reports, most reports first, and the removed ones, last published first
 * (when a level was removed is not stored).
 */
export async function listReports(
  request: Request,
  env: Env,
): Promise<Response> {
  if (!(await isAdmin(request, env))) return refuse("forbidden", 403);
  const [open, removed] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare(
      `SELECT c.id, c.type, c.title, c.difficulty,
         coalesce(p.nickname, '') AS author,
         c.published_at AS publishedAt,
         (SELECT count(*) FROM creation_plays WHERE creation_id = c.id)
           AS plays,
         (SELECT count(solved_at) FROM creation_plays WHERE creation_id = c.id)
           AS solves,
         json_group_object(r.reason, r.n) AS reasons, sum(r.n) AS reports
       FROM (
         SELECT creation_id, reason, count(*) AS n, min(at) AS first
         FROM creation_reports WHERE resolved_at IS NULL
         GROUP BY creation_id, reason
       ) r JOIN creations c ON c.id = r.creation_id
         LEFT JOIN players p ON p.id = c.player_id
       WHERE c.status = 'published'
       GROUP BY c.id ORDER BY reports DESC, min(r.first), c.id LIMIT ?`,
    ).bind(MAX_LISTED),
    env.DB.prepare(
      `SELECT c.id, c.type, c.title, coalesce(p.nickname, '') AS author,
         c.removed_reason AS reason
       FROM creations c LEFT JOIN players p ON p.id = c.player_id
       WHERE c.status = 'removed'
       ORDER BY c.published_at DESC, c.id LIMIT ?`,
    ).bind(MAX_LISTED),
  ]);
  return answer({
    open: open?.results.map((row) => ({
      ...row,
      reasons: JSON.parse(String(row.reasons)),
    })),
    removed: removed?.results,
  });
}

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("remove"), reason: z.enum(REPORT_REASONS) }),
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("dismiss") }),
]);

/**
 * `POST /api/admin/creations/:id` `{ action, reason? }` → `{ ok: true }`.
 * `remove` takes a published level down and `restore` puts it back; `remove`
 * and `dismiss` close its open reports. Removing a removed level is refused
 * too: `ok` would say that the new reason was kept.
 */
export async function moderate(
  request: Request,
  env: Env,
  id: string,
): Promise<Response> {
  if (!(await isAdmin(request, env))) return refuse("forbidden", 403);
  if (!isCreationId(id)) return refuse("not-found", 404);
  const body = await parseBody(request, Action);
  if (!body) return refuse("bad-request", 400);

  // Runs before the level is removed, in the same transaction: when the level
  // is not published, neither of the two changes anything.
  const close = env.DB.prepare(
    `UPDATE creation_reports SET resolved_at = ?2
     WHERE creation_id = ?1 AND resolved_at IS NULL AND EXISTS
       (SELECT 1 FROM creations WHERE id = ?1 AND status = 'published')`,
  ).bind(id, Date.now());
  if (body.action === "remove") {
    const [, level] = await env.DB.batch([
      close,
      env.DB.prepare(
        `UPDATE creations SET status = 'removed', removed_reason = ?
         WHERE id = ? AND status = 'published'`,
      ).bind(body.reason, id),
    ]);
    if (level?.meta.changes === 1) return answer({ ok: true });
  } else if (body.action === "restore") {
    const { meta } = await env.DB.prepare(
      `UPDATE creations SET status = 'published', removed_reason = NULL
       WHERE id = ? AND status = 'removed'`,
    )
      .bind(id)
      .run();
    if (meta.changes === 1) return answer({ ok: true });
  } else {
    await close.run();
  }

  const status = await env.DB.prepare(
    "SELECT status FROM creations WHERE id = ?",
  )
    .bind(id)
    .first<string>("status");
  if (status === null) return refuse("not-found", 404);
  if (body.action === "restore") return refuse("not-removed", 409);
  // Dismissed, also when there was no report left to close.
  return body.action === "dismiss" && status === "published"
    ? answer({ ok: true })
    : refuse("not-published", 409);
}
