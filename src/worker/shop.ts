import { z } from "zod";
import { addDays, isDay, utcDay } from "../core/day.ts";
import { DOOR_HINTS, doorNo } from "../core/doors.ts";
import {
  archiveSpend,
  freezeSpend,
  hintSpend,
  type LedgerEntry,
  themeSpend,
  typeSpend,
} from "../core/economy/ledger.ts";
import { MAX_FREEZES, THEMES, typePrice } from "../core/economy/rules.ts";
import { freezeDays, streakOf } from "../core/economy/streak.ts";
import { LevelId } from "../core/level.ts";
import { badRequest, json, notFound, parseBody } from "./api.ts";
import { playableLevel } from "./doors.ts";
import { addSpends, hasRow, readGame } from "./economy.ts";
import type { Call } from "./play.ts";

/** Spends once: a row already in the ledger is paid for. */
async function spend({ env, player }: Call, row: LedgerEntry) {
  const [, paid] = await env.DB.batch([
    addSpends(env, player.id, [row]),
    hasRow(env, player.id, row.id),
  ]);
  return paid?.results.length === 1
    ? json({ ok: true })
    : json({ ok: false, reason: "stars" });
}

const Hint = z.object({ levelId: LevelId, n: z.int().min(1).max(9999) });

/**
 * `POST /api/hints` `{ levelId, n }`: the n-th hint of a level, paid once. A
 * door sells only `DOOR_HINTS`, and none while it is locked.
 */
export async function takeHint(call: Call) {
  const body = await parseBody(call.request, Hint);
  if (!body) return badRequest();
  const { levelId, n } = body;
  if (doorNo(levelId) !== null && n > DOOR_HINTS) return badRequest();
  const { env, player } = call;
  if (!(await playableLevel(env, player.id, levelId))) return notFound();
  return spend(call, hintSpend(levelId, n, Date.now()));
}

const Buy = z.union([
  z.object({
    item: z.enum(["archive", ...THEMES.map((t) => `theme:${t}` as const)]),
  }),
  z.object({
    item: z.literal("freeze"),
    n: z.int().min(1).max(MAX_FREEZES),
    day: z.string().refine(isDay).optional(),
  }),
  z.object({ item: z.templateLiteral(["type:", z.string()]) }),
]);

/**
 * `POST /api/shop` `{ item }`; a theme bought is also the one shown. `type:` and
 * a name is a puzzle type; one that is not on sale is a bad request. A freeze
 * comes with `n`, how many to hold with it, and `day`, the UTC day that was
 * counted for: asked for again (a second click, a lost answer), even after
 * midnight, it is not paid for again. A `day` that is missing or more than one
 * day away is the server's.
 */
export async function buy(call: Call) {
  const { env, player } = call;
  const body = await parseBody(call.request, Buy);
  if (!body) return badRequest();
  const { item } = body;
  const at = Date.now();
  if (item === "archive") return spend(call, archiveSpend(at));
  if (item === "freeze") {
    const today = utcDay(at);
    const { ledger, daySolves } = await readGame(env, player.id);
    const { freezes } = streakOf(
      Object.keys(daySolves),
      freezeDays(ledger),
      today,
    );
    if (freezes >= body.n) return json({ ok: true });
    const near = [addDays(today, -1), today, addDays(today, 1)];
    const day = near.find((d) => d === body.day) ?? today;
    // The id is made of what was asked, not of `freezes`, which can go down at
    // midnight: the same request is always the same row.
    return spend(call, freezeSpend(body.n, at, day));
  }
  const type = item.startsWith("type:") ? item.slice("type:".length) : "";
  const price = typePrice(type);
  if (price !== undefined) return spend(call, typeSpend(type, price, at));
  const theme = THEMES.find((t) => item === `theme:${t}`);
  if (!theme) return badRequest();
  const res = await spend(call, themeSpend(theme, at));
  await chooseTheme(call, theme);
  return res;
}

/** Shows a theme the player owns; false when they do not. */
export async function chooseTheme(
  { env, player }: Call,
  theme: string,
): Promise<boolean> {
  const { meta } = await env.DB.prepare(
    `UPDATE players SET theme = ?1 WHERE id = ?2
     AND EXISTS (SELECT 1 FROM ledger WHERE player_id = ?2 AND id = ?3)`,
  )
    .bind(theme, player.id, `theme:${theme}`)
    .run();
  return meta.changes === 1;
}
