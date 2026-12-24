import { z } from "zod";
import {
  PICTURE_MAX,
  PICTURE_SIDE,
  pictureId,
  randomAvatar,
} from "../core/avatar.ts";
import { isAdmin } from "./admin.ts";
import {
  badRequest,
  clientKey,
  json,
  NO_STORE,
  notFound,
  randomToken,
  readBody,
} from "./api.ts";
import type { Call } from "./play.ts";

// Players' own pictures as avatars. The browser has already made a small
// square JPEG of what was picked; here only that is taken in, and it is served
// as nothing else. Anybody can see one who has its address: it stands on the
// leaderboards. The admin can remove one.

const Body = z.object({ data: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/) });

/**
 * Width and height as a JPEG's header says them, null when it is not one. A
 * small file can claim a huge picture, and every visitor's browser would have
 * to hold it.
 */
function jpegSize(b: Uint8Array): [number, number] | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const word = (i: number) => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
  for (let i = 2; i + 9 <= b.length; i += 2 + word(i + 2)) {
    const marker = b[i + 1] ?? 0;
    if (b[i] !== 0xff) return null;
    // Baseline or progressive: what browsers write.
    if (marker >= 0xc0 && marker <= 0xc2) return [word(i + 7), word(i + 5)];
    // Before it only known segments with a length: past any other a browser
    // could read on from another place than this does.
    const known =
      (marker & 0xf0) === 0xe0 || [0xc4, 0xdb, 0xdd, 0xfe].includes(marker);
    if (!known || word(i + 2) < 2) return null;
  }
  return null;
}

function decode(base64: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** `POST /api/me/picture` `{ data }` (a JPEG in base64) → `{ avatar }` */
export async function savePicture({ request, env, player }: Call) {
  const max = Math.ceil(PICTURE_MAX / 3) * 4;
  const body = Body.safeParse(await readBody(request, max + 100));
  const bytes = body.success ? decode(body.data.data) : null;
  if (!bytes || bytes.length > PICTURE_MAX) return badRequest();
  const size = jpegSize(bytes);
  if (size?.[0] !== PICTURE_SIDE || size[1] !== PICTURE_SIDE) {
    return badRequest();
  }
  const id = randomToken();
  const avatar = `pic-${id}`;
  await env.DB.batch([
    env.DB.prepare(
      `INSERT OR REPLACE INTO pictures (player_id, id, data, at)
       SELECT id, ?, ?, ? FROM players WHERE id = ?`,
    ).bind(id, bytes, Date.now(), player.id),
    env.DB.prepare("UPDATE players SET avatar = ? WHERE id = ?").bind(
      avatar,
      player.id,
    ),
  ]);
  return json({ avatar }, 200, NO_STORE);
}

/**
 * `GET /api/pictures/:id`, for everybody. A picture never changes, but it can
 * be removed: it is kept for an hour at most. What is not kept counts as a call.
 */
export async function picture(
  request: Request,
  env: Env,
  id: string,
): Promise<Response> {
  if (!pictureId(`pic-${id}`)) return notFound();
  const { origin, pathname } = new URL(request.url);
  const key = new Request(`${origin}${pathname}`);
  const hit = await caches.default.match(key);
  if (hit) return new Response(hit.body, hit);
  if (!(await env.API_CALLS.limit({ key: clientKey(request) })).success) {
    return json({ error: "too-many" }, 429);
  }
  const row = await env.DB.prepare("SELECT data FROM pictures WHERE id = ?")
    .bind(id)
    .first<{ data: number[] }>();
  if (!row) return notFound();
  const res = new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
  await caches.default.put(key, res.clone());
  return res;
}

/** Its kept copy goes too: a deleted picture would be served from it. */
export const dropCached = (request: Request, id: string) =>
  caches.default.delete(
    new Request(`${new URL(request.url).origin}/api/pictures/${id}`),
  );

const forbidden = () => json({ error: "forbidden" }, 403, NO_STORE);
const MAX_LISTED = 100;

/** `GET /api/admin/pictures` → `{ pictures: { avatar, nickname, at }[] }`, newest first. */
export async function listPictures(
  request: Request,
  env: Env,
): Promise<Response> {
  if (!(await isAdmin(request, env))) return forbidden();
  const { results } = await env.DB.prepare(
    `SELECT 'pic-' || c.id AS avatar, p.nickname, c.at
     FROM pictures c JOIN players p ON p.id = c.player_id
     ORDER BY c.at DESC, c.id LIMIT ?`,
  )
    .bind(MAX_LISTED)
    .all();
  return json({ pictures: results }, 200, NO_STORE);
}

/** `DELETE /api/admin/pictures/:id`: its player gets a random animal instead. */
export async function removePicture(
  request: Request,
  env: Env,
  id: string,
): Promise<Response> {
  if (!(await isAdmin(request, env))) return forbidden();
  const [, removed] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE players SET avatar = ?
       WHERE id = (SELECT player_id FROM pictures WHERE id = ?)`,
    ).bind(randomAvatar(), id),
    env.DB.prepare("DELETE FROM pictures WHERE id = ?").bind(id),
  ]);
  if (!removed?.meta.changes) return notFound();
  await dropCached(request, id);
  return json({ ok: true }, 200, NO_STORE);
}
