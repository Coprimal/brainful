import { z } from "zod";
import { canonical } from "../core/canonical.ts";
import {
  ADMIN_OWNER,
  cleanTitle,
  isCreationId,
  MAX_DOC_BYTES,
  MAX_DRAFTS,
  MAX_PUBLISHED_A_DAY,
  newCreationId,
} from "../core/creation.ts";
import { utcDay } from "../core/day.ts";
import { Difficulty, type Level } from "../core/level.ts";
import { levelType } from "../core/registry.ts";
import { json, NO_STORE, parseBody, sha256 } from "./api.ts";
import type { Call } from "./play.ts";

// A player's own levels. Every statement names the owner, so another player's
// id is simply not found. The owner can be ADMIN_OWNER (play.ts), which has no
// row in `players`: do not join it.

const answer = (body: unknown, status = 200) => json(body, status, NO_STORE);
const refuse = (error: string, status: number) => answer({ error }, status);
const notFound = () => refuse("not-found", 404);
const badRequest = () => refuse("bad-request", 400);

type Row = {
  type: string;
  title: string;
  doc: string;
  rev: number;
  status: "draft" | "published" | "withdrawn" | "removed";
};

/** The level the path names, when it is the player's own. */
const own = async ({ env, player, id }: Call) =>
  isCreationId(id)
    ? env.DB.prepare(
        `SELECT type, title, doc, rev, status FROM creations
         WHERE id = ? AND player_id = ?`,
      )
        .bind(id, player.id)
        .first<Row>()
    : null;

// JSON nested thousands deep can be read but not written again: it would be
// stored, and then every answer with it would fail. No board comes near 100.
const flatEnough = (value: unknown, left = 100): boolean =>
  typeof value !== "object" ||
  value === null ||
  (left > 0 && Object.values(value).every((v) => flatEnough(v, left - 1)));

/** The text to store for `{ level, solved? }`, or null when it is refused. */
function docText(doc: unknown): string | null {
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) {
    return null;
  }
  if (!Object.hasOwn(doc, "level") || !flatEnough(doc)) return null;
  const text = JSON.stringify(doc);
  const { length } = new TextEncoder().encode(text);
  return length <= MAX_DOC_BYTES ? text : null;
}

// An app's own request always fits MAX_BODY_BYTES: the document is escaped the
// same way when it is measured, and a title adds 160 bytes at most.
const Title = z
  .string()
  .transform(cleanTitle)
  .refine((s) => s !== null);
const Doc = z
  .unknown()
  .transform(docText)
  .refine((s) => s !== null);

/** `GET /api/creations` → `{ entries }`, newest first, without their `doc`. */
export async function listCreations({ env, player }: Call) {
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.type, c.title, c.status,
       iif(c.status = 'published', c.difficulty, NULL) AS difficulty,
       c.removed_reason AS removedReason, c.created_at AS createdAt,
       c.updated_at AS updatedAt, c.published_at AS publishedAt,
       count(p.player_id) AS plays, count(p.solved_at) AS solves
     FROM creations c LEFT JOIN creation_plays p ON p.creation_id = c.id
     WHERE c.player_id = ? GROUP BY c.id ORDER BY c.updated_at DESC`,
  )
    .bind(player.id)
    .all();
  return answer({ entries: results });
}

const Create = z.object({
  type: z.string().refine((type) => levelType(type)?.creatable),
  title: Title.optional(),
  doc: Doc,
});

/** `POST /api/creations` `{ type, doc, title? }` → `{ id, rev }` */
export async function createCreation({ request, env, player }: Call) {
  const body = await parseBody(request, Create);
  if (!body) return badRequest();
  const id = newCreationId();
  // The limit is part of the insert, so two requests cannot both pass it. So
  // is the player: the account may have been deleted while the body came in.
  const { meta } = await env.DB.prepare(
    `INSERT INTO creations
     (id, player_id, type, title, doc, created_at, updated_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?6
     WHERE (SELECT count(*) FROM creations
            WHERE player_id = ?2 AND status = 'draft') < ?7
       AND (?2 = '${ADMIN_OWNER}'
         OR EXISTS (SELECT 1 FROM players WHERE id = ?2))`,
  )
    .bind(
      id,
      player.id,
      body.type,
      body.title ?? "",
      body.doc,
      Date.now(),
      MAX_DRAFTS,
    )
    .run();
  return meta.changes === 1 ? answer({ id, rev: 1 }) : refuse("limit", 409);
}

/** `GET /api/creations/:id` → `{ id, type, title, doc, rev, status }` */
export async function getCreation(call: Call) {
  const row = await own(call);
  if (!row) return notFound();
  return answer({ id: call.id, ...row, doc: JSON.parse(row.doc) });
}

const Save = z.object({ rev: z.int().min(1), title: Title, doc: Doc });

/**
 * `PUT /api/creations/:id` `{ rev, title, doc }` → `{ rev }`. `rev` is the one
 * the edit is based on; when it is not the stored one, nothing is written and
 * the answer (409 `stale`) carries what is stored.
 */
export async function saveCreation(call: Call) {
  const { request, env, player, id } = call;
  if (!isCreationId(id)) return notFound();
  const body = await parseBody(request, Save);
  if (!body) return badRequest();
  const { meta } = await env.DB.prepare(
    `UPDATE creations SET title = ?, doc = ?, rev = rev + 1, updated_at = ?
     WHERE id = ? AND player_id = ? AND status = 'draft' AND rev = ?`,
  )
    .bind(body.title, body.doc, Date.now(), id, player.id, body.rev)
    .run();
  if (meta.changes === 1) return answer({ rev: body.rev + 1 });
  const row = await own(call);
  if (!row) return notFound();
  if (row.status !== "draft") return refuse("not-draft", 409);
  const { rev, title, doc } = row;
  return answer({ error: "stale", rev, title, doc: JSON.parse(doc) }, 409);
}

/** `DELETE /api/creations/:id`: drafts only. */
export async function deleteCreation(call: Call) {
  const { env, player, id } = call;
  const { meta } = await env.DB.prepare(
    "DELETE FROM creations WHERE id = ? AND player_id = ? AND status = 'draft'",
  )
    .bind(id, player.id)
    .run();
  if (meta.changes === 1) return answer({ ok: true });
  return (await own(call)) ? refuse("not-draft", 409) : notFound();
}

const Copy = z.object({ title: Title.optional() });

/**
 * `POST /api/creations/:id/copy` `{ title? }` → `{ id, rev }`: a new draft with
 * the same document, the author's solve in it included, and the same title when
 * none is given. Not of a level the admin removed.
 */
export async function copyCreation(call: Call) {
  const { request, env, player } = call;
  const body = await parseBody(request, Copy);
  if (!body) return badRequest();
  const id = newCreationId();
  const { meta } = await env.DB.prepare(
    `INSERT INTO creations
     (id, player_id, type, title, doc, created_at, updated_at)
     SELECT ?1, player_id, type, coalesce(?6, title), doc, ?2, ?2
     FROM creations
     WHERE id = ?3 AND player_id = ?4 AND status <> 'removed'
       AND (SELECT count(*) FROM creations
            WHERE player_id = ?4 AND status = 'draft') < ?5`,
  )
    .bind(id, Date.now(), call.id, player.id, MAX_DRAFTS, body.title ?? null)
    .run();
  if (meta.changes === 1) return answer({ id, rev: 1 });
  const row = await own(call);
  if (!row) return notFound();
  return refuse(row.status === "removed" ? "removed" : "limit", 409);
}

/** Any JSON that can be stored and read back. */
export const Flat = z.unknown().refine((value) => flatEnough(value));
const Publish = z.object({
  rev: z.int().min(1),
  data: Flat,
  submission: Flat,
  difficulty: Difficulty,
});

// What stops a draft from being published. The UPDATE and the look for the
// reason after it share these, and so their first six parameters: ?1 id,
// ?2 player, ?3 type, ?4 data_hash, ?5 the start of the day, ?6 the limit.
const DAY_IS_FULL = `(SELECT count(*) FROM creations
  WHERE player_id = ?2 AND published_at >= ?5) >= ?6`;
const PUBLISHED_BEFORE = `EXISTS (SELECT 1 FROM creations
  WHERE type = ?3 AND data_hash = ?4 AND status = 'published'
    AND player_id = ?2)`;
// "copied" stops only the player it was taken from: the real author may
// publish it. "offensive-title" stops nobody, the board was fine.
const REMOVED_BEFORE = `EXISTS (SELECT 1 FROM creations
  WHERE type = ?3 AND data_hash = ?4 AND status = 'removed'
    AND (removed_reason IN ('broken', 'other')
      OR (removed_reason = 'copied' AND player_id = ?2)))`;

/**
 * `POST /api/creations/:id/publish` `{ rev, data, submission, difficulty }` →
 * `{ ok: true }` or `{ ok: false, reason }`. The submission is the author's own
 * solve; whether it is the only one was the editor's to check.
 */
export async function publishCreation(call: Call) {
  const { request, env, player, id } = call;
  const row = await own(call);
  if (!row) return notFound();
  const body = await parseBody(request, Publish);
  const type = levelType(row.type);
  if (!body || !type?.creatable) return badRequest();
  const parsed = type.schema.safeParse(body.data);
  if (!parsed.success) return badRequest();
  const { rev, submission, difficulty } = body;
  const { data } = parsed;
  const now = Date.now();
  const today = utcDay(now);
  const level: Level = {
    id,
    type: row.type,
    difficulty,
    no: 1,
    credit: { name: player.nickname },
    added: today,
    data,
  };
  const no = (reason: string) => answer({ ok: false, reason });
  if (!type.verify(level, submission).ok) return no("wrong");

  const shared = [
    id,
    player.id,
    row.type,
    await sha256(canonical(data)),
    Date.parse(today),
    MAX_PUBLISHED_A_DAY,
  ];
  // Every condition is part of the update, so two requests cannot both pass.
  const { meta } = await env.DB.prepare(
    `UPDATE creations SET status = 'published', data = ?7, solution = ?8,
       difficulty = ?9, data_hash = ?4, published_at = ?10
     WHERE id = ?1 AND player_id = ?2 AND status = 'draft' AND rev = ?11
       AND NOT (${DAY_IS_FULL})
       AND NOT ${PUBLISHED_BEFORE} AND NOT ${REMOVED_BEFORE}`,
  )
    .bind(
      ...shared,
      JSON.stringify(data),
      JSON.stringify(submission),
      difficulty,
      now,
      rev,
    )
    .run();
  if (meta.changes === 1) return answer({ ok: true });
  const why = await env.DB.prepare(
    `SELECT status, rev, data_hash = ?4 AS same, ${DAY_IS_FULL} AS full,
       ${PUBLISHED_BEFORE} AS published, ${REMOVED_BEFORE} AS removed
     FROM creations WHERE id = ?1 AND player_id = ?2`,
  )
    .bind(...shared)
    .first<
      Pick<Row, "status" | "rev"> &
        Record<"same" | "full" | "published" | "removed", number | null>
    >();
  if (!why) return notFound();
  // Published by an earlier request whose answer got lost.
  if (why.status === "published" && why.same) return answer({ ok: true });
  if (why.status !== "draft") return refuse("not-draft", 409);
  if (why.rev !== rev) return no("stale");
  if (why.full) return no("daily-limit");
  if (why.published) return no("published-before");
  if (why.removed) return no("removed-before");
  return no("stale"); // what stopped it is gone again: trying again helps
}

/**
 * `POST /api/creations/:id/withdraw`: the author takes a published level down.
 * It can be copied, but never published again.
 */
export async function withdrawCreation(call: Call) {
  const { env, player, id } = call;
  const { meta } = await env.DB.prepare(
    `UPDATE creations SET status = 'withdrawn'
     WHERE id = ? AND player_id = ? AND status = 'published'`,
  )
    .bind(id, player.id)
    .run();
  if (meta.changes === 1) return answer({ ok: true });
  const row = await own(call);
  if (!row) return notFound();
  return row.status === "withdrawn"
    ? answer({ ok: true })
    : refuse("not-published", 409);
}
