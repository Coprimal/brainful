import { z } from "zod";
import {
  cleanTitle,
  isCreationId,
  MAX_DOC_BYTES,
  MAX_DRAFTS,
  newCreationId,
} from "../core/creation.ts";
import { levelType } from "../core/registry.ts";
import { json, NO_STORE, parseBody } from "./api.ts";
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
  // The limit is part of the insert, so two requests cannot both pass it.
  const { meta } = await env.DB.prepare(
    `INSERT INTO creations
     (id, player_id, type, title, doc, created_at, updated_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?6
     WHERE (SELECT count(*) FROM creations
            WHERE player_id = ?2 AND status = 'draft') < ?7`,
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
