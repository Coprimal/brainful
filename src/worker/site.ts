import { z } from "zod";
import { addDays, isDay, utcDay } from "../core/day.ts";
import { LevelId } from "../core/level.ts";
import { monthOf, ownOf, siteOf } from "../core/site.ts";
import { badRequest, json, NO_STORE, readBody } from "./api.ts";
import { catalogue } from "./catalogue.ts";
import { shared } from "./leaderboard.ts";

// What the pages need to know of the published levels without their list: the
// counts, the picks and a player's own levels. For guests too. The core gets
// the catalogue's own array, never a copy: it keeps its index per array.

/**
 * `GET /api/site?day=` → `Site`: the counts and the picks of the server's today
 * or the day before, for a request that left just before midnight.
 */
export async function site(request: Request, env: Env): Promise<Response> {
  const today = utcDay(Date.now());
  const day = new URL(request.url).searchParams.get("day");
  if (day !== today && day !== addDays(today, -1)) return badRequest();
  return shared(request, async () => siteOf((await catalogue(env)).all, day), {
    day,
  });
}

/**
 * `GET /api/picks?month=` → `MonthPicks`: the past Puzzles of the Day of a
 * month; of the current one when the month asked for cannot be shown.
 */
export async function monthPicks(
  request: Request,
  env: Env,
): Promise<Response> {
  const today = utcDay(Date.now());
  const asked = `${new URL(request.url).searchParams.get("month")}-01`;
  const month = (isDay(asked) && asked <= today ? asked : today).slice(0, 7);
  return shared(
    request,
    async () => monthOf((await catalogue(env)).all, month, today),
    { month, day: today }, // a month grows by a day at midnight
  );
}

const MAX_OWN_BYTES = 128 * 1024;

const OwnBody = z.object({
  ids: z.array(LevelId).max(5000),
  days: z.array(z.string().refine(isDay)).max(400),
});

/**
 * `POST /api/own` `{ ids, days }` → `Own`: the published levels among `ids`, and
 * the picks of each of `days` up to today. A POST only because the ids do not
 * fit in an address: it changes nothing.
 */
export async function own(request: Request, env: Env): Promise<Response> {
  const today = utcDay(Date.now());
  const body = OwnBody.safeParse(await readBody(request, MAX_OWN_BYTES));
  if (!body.success) return badRequest();
  const { ids, days } = body.data;
  const { byId, all } = await catalogue(env);
  return json(ownOf(byId, all, ids, days, today), 200, NO_STORE);
}
