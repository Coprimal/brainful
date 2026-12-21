import { z } from "zod";
import { utcDay } from "../core/day.ts";
import {
  archiveSpend,
  freezeSpend,
  hintSpend,
  type LedgerEntry,
  themeSpend,
} from "../core/economy/ledger.ts";
import { MAX_FREEZES, THEMES } from "../core/economy/rules.ts";
import { freezeDays, streakOf } from "../core/economy/streak.ts";
import { LevelId } from "../core/level.ts";
import { badRequest, json, notFound, parseBody } from "./api.ts";
import { addSpends, hasRow, readGame } from "./economy.ts";
import { levels } from "./levels.ts";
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

/** `POST /api/hints` `{ levelId, n }`: the n-th hint of a level, paid once. */
export async function takeHint(call: Call) {
  const body = await parseBody(call.request, Hint);
  if (!body) return badRequest();
  if (!levels.has(body.levelId)) return notFound();
  return spend(call, hintSpend(body.levelId, body.n, Date.now()));
}

const Buy = z.object({
  item: z.enum([
    "freeze",
    "archive",
    ...THEMES.map((t) => `theme:${t}` as const),
  ]),
});

/** `POST /api/shop` `{ item }`; a theme bought is also the one shown. */
export async function buy(call: Call) {
  const { env, player } = call;
  const body = await parseBody(call.request, Buy);
  if (!body) return badRequest();
  const { item } = body;
  const at = Date.now();
  if (item === "archive") return spend(call, archiveSpend(at));
  if (item === "freeze") {
    const { ledger, daySolves } = await readGame(env, player.id);
    const { freezes } = streakOf(
      Object.keys(daySolves),
      freezeDays(ledger),
      utcDay(at),
    );
    if (freezes >= MAX_FREEZES) return json({ ok: false, reason: "full" });
    return spend(call, freezeSpend(freezes + 1, at));
  }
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
