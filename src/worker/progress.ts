import { z } from "zod";
import { isAvatar } from "../core/avatar.ts";
import { balance } from "../core/economy/ledger.ts";
import { THEMES } from "../core/economy/rules.ts";
import { cleanNickname } from "../core/nickname.ts";
import { badRequest, json, NO_STORE, notFound, parseBody } from "./api.ts";
import { catalogue } from "./catalogue.ts";
import { readGame } from "./economy.ts";
import type { Call } from "./play.ts";
import { chooseTheme } from "./shop.ts";

type SolveRow = {
  level_id: string;
  solved_at: number;
  duration_ms: number;
  hinted: number;
  submission: string;
};

/**
 * `GET /api/progress`: the client's `GameState` (src/client/store/game.ts),
 * the same shape as a guest's, and `me`, whose it is: one answer, so the two
 * can never be of different players. The streak and the badges are worked out from
 * it by src/core, as they are for a guest.
 */
export async function progress({ env, player }: Call) {
  const [game, rest] = await Promise.all([
    readGame(env, player.id),
    env.DB.batch([
      env.DB.prepare(
        `SELECT level_id, solved_at, duration_ms, hinted, submission
         FROM solves WHERE player_id = ? ORDER BY solved_at`,
      ).bind(player.id),
      env.DB.prepare(
        "SELECT level_id FROM favorites WHERE player_id = ? ORDER BY at",
      ).bind(player.id),
      env.DB.prepare("SELECT shares FROM players WHERE id = ?").bind(player.id),
    ]),
  ]);
  const [solves, hearts, me] = rest.map((r) => r.results) as [
    SolveRow[],
    { level_id: string }[],
    { shares: number }[],
  ];
  const { id, nickname, avatar, hidden } = player;
  return json(
    {
      me: { id, nickname, avatar, hidden: hidden === 1 },
      solves: Object.fromEntries(
        solves.map((s) => [
          s.level_id,
          {
            at: s.solved_at,
            ms: s.duration_ms,
            hinted: s.hinted === 1,
            submission: JSON.parse(s.submission),
          },
        ]),
      ),
      daySolves: game.daySolves,
      ledger: game.ledger,
      balance: balance(game.ledger),
      hearts: hearts.map((h) => h.level_id),
      theme: player.theme,
      shares: me[0]?.shares ?? 0,
    },
    200,
    NO_STORE,
  );
}

const Profile = z.strictObject({
  nickname: z
    .string()
    .transform(cleanNickname)
    .refine((s) => s !== null)
    .optional(),
  avatar: z.string().refine(isAvatar).optional(),
  hidden: z.boolean().optional(),
  /** null: the default look. */
  theme: z.enum(THEMES).nullable().optional(),
});

/** `PATCH /api/me` `{ nickname?, avatar?, hidden?, theme? }` */
export async function editMe(call: Call) {
  const { env, player } = call;
  const body = await parseBody(call.request, Profile);
  if (!body) return badRequest();
  const { nickname, avatar, hidden, theme } = body;
  if (theme && !(await chooseTheme(call, theme))) {
    return json({ error: "not-owned" }, 403);
  }
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE players SET nickname = coalesce(?, nickname),
       avatar = coalesce(?, avatar), hidden = coalesce(?, hidden),
       theme = iif(?, NULL, theme) WHERE id = ?`,
    ).bind(
      nickname ?? null,
      avatar ?? null,
      hidden === undefined ? null : Number(hidden),
      theme === null ? 1 : 0,
      player.id,
    ),
    // An animal in place of an own picture: that one is not kept.
    ...(avatar
      ? [
          env.DB.prepare("DELETE FROM pictures WHERE player_id = ?").bind(
            player.id,
          ),
        ]
      : []),
  ]);
  return json({ ok: true });
}

/** `PUT /api/favorites/:levelId` */
export async function addFavorite({ env, player, id }: Call) {
  if (!(await catalogue(env)).byId.has(id)) return notFound();
  await env.DB.prepare(
    "INSERT OR IGNORE INTO favorites (player_id, level_id, at) VALUES (?, ?, ?)",
  )
    .bind(player.id, id, Date.now())
    .run();
  return json({ ok: true });
}

/** `DELETE /api/favorites/:levelId` */
export async function removeFavorite({ env, player, id }: Call) {
  await env.DB.prepare(
    "DELETE FROM favorites WHERE player_id = ? AND level_id = ?",
  )
    .bind(player.id, id)
    .run();
  return json({ ok: true });
}

/** `POST /api/share`: counts one share. */
export async function share({ env, player }: Call) {
  await env.DB.prepare("UPDATE players SET shares = shares + 1 WHERE id = ?")
    .bind(player.id)
    .run();
  return json({ ok: true });
}
