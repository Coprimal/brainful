import { json, NO_STORE, wrongMethod } from "./api.ts";
import { extendAttempt, startAttempt, submitAttempt } from "./attempts.ts";
import {
  copyCreation,
  createCreation,
  deleteCreation,
  getCreation,
  listCreations,
  saveCreation,
} from "./creations.ts";
import { importProgress } from "./import.ts";
import { myRank } from "./leaderboard.ts";
import {
  addFavorite,
  editMe,
  progress,
  removeFavorite,
  share,
} from "./progress.ts";
import { me, type Player, sessionPlayer } from "./session.ts";
import { buy, takeHint } from "./shop.ts";

/** One request of a signed-in player; `id` is the part of the path it names. */
export type Call = { request: Request; env: Env; player: Player; id: string };
type Handler = (call: Call) => Response | Promise<Response>;

// `*` stands for the one part of the path that varies.
const ROUTES: Record<string, Record<string, Handler>> = {
  "/api/me": { GET: me, PATCH: editMe },
  "/api/progress": { GET: progress },
  "/api/progress/import": { POST: importProgress },
  "/api/attempts": { POST: startAttempt },
  "/api/attempts/*/submit": { POST: submitAttempt },
  "/api/attempts/*/extend": { POST: extendAttempt },
  "/api/hints": { POST: takeHint },
  "/api/shop": { POST: buy },
  "/api/favorites/*": { PUT: addFavorite, DELETE: removeFavorite },
  "/api/share": { POST: share },
  "/api/boards/*/me": { GET: myRank },
  "/api/creations": { GET: listCreations, POST: createCreation },
  "/api/creations/*": {
    GET: getCreation,
    PUT: saveCreation,
    DELETE: deleteCreation,
  },
  "/api/creations/*/copy": { POST: copyCreation },
};

/** The routes that need a session; undefined for any other path. */
export async function playRoute(
  request: Request,
  env: Env,
): Promise<Response | undefined> {
  const parts = new URL(request.url).pathname.split("/");
  const id = parts[3] ?? "";
  const pattern = (at?: number) =>
    parts.map((p, i) => (i === at ? "*" : p)).join("/");
  const path = [pattern(), pattern(3)].find((p) => Object.hasOwn(ROUTES, p));
  const route = path && ROUTES[path];
  if (!route) return undefined;
  const handler = Object.hasOwn(route, request.method)
    ? route[request.method]
    : undefined;
  if (!handler) return wrongMethod(Object.keys(route).join(", "));
  const player = await sessionPlayer(request, env);
  if (!player) return json({ error: "no-session" }, 401, NO_STORE);
  return handler({ request, env, player, id });
}
