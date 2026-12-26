import { ADMIN_OWNER } from "../core/creation.ts";
import { deleteAccount } from "./account.ts";
import { isAdmin } from "./admin.ts";
import { json, NO_STORE, wrongMethod } from "./api.ts";
import { extendAttempt, startAttempt, submitAttempt } from "./attempts.ts";
import { startLink } from "./auth.ts";
import {
  reportCommunity,
  solveCommunity,
  startCommunity,
} from "./community.ts";
import {
  copyCreation,
  createCreation,
  deleteCreation,
  getCreation,
  listCreations,
  publishCreation,
  saveCreation,
  withdrawCreation,
} from "./creations.ts";
import { importProgress } from "./import.ts";
import {
  answerPuzzle,
  getIq,
  openTest,
  pausePuzzle,
  startPuzzle,
} from "./iq.ts";
import { myRank } from "./leaderboard.ts";
import {
  addPasskey,
  passkeyOptions,
  removePasskey,
  renamePasskey,
} from "./passkeys.ts";
import { savePicture } from "./pictures.ts";
import {
  addFavorite,
  editMe,
  progress,
  removeFavorite,
  share,
} from "./progress.ts";
import { me, type Player, sessionPlayer } from "./session.ts";
import { buy, takeHint } from "./shop.ts";
import { listWays, unlink } from "./ways.ts";

/**
 * One request of a signed-in player, or of ADMIN on the ADMIN_ROUTES when it
 * asks for that; `id` is the part of the path it names.
 */
export type Call = { request: Request; env: Env; player: Player; id: string };
type Handler = (call: Call) => Response | Promise<Response>;

// In both lists `*` stands for the one part of the path that varies.
type Routes = Record<string, Record<string, Handler>>;

/**
 * The only routes that take `?as=admin`: then the admin is the owner, whatever
 * session there is. Never without it: a player whose session has ended must get
 * 401, not the admin's levels, also where the admin plays (on localhost
 * everybody is the admin).
 */
const ADMIN_ROUTES: Routes = {
  "/api/creations": { GET: listCreations, POST: createCreation },
  "/api/creations/*": {
    GET: getCreation,
    PUT: saveCreation,
    DELETE: deleteCreation,
  },
  "/api/creations/*/copy": { POST: copyCreation },
};
const ADMIN: Player = {
  id: ADMIN_OWNER,
  nickname: "Brainful",
  avatar: "fox-1",
  hidden: 0,
  theme: null,
  signed_in_at: 0,
};

const ROUTES: Routes = {
  "/api/me": { GET: me, PATCH: editMe, DELETE: deleteAccount },
  "/api/me/picture": { POST: savePicture },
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
  "/api/passkeys/options": { POST: passkeyOptions },
  "/api/passkeys": { POST: addPasskey },
  "/api/passkeys/*": { PATCH: renamePasskey, DELETE: removePasskey },
  "/api/ways": { GET: listWays },
  "/api/links/*": { POST: startLink, DELETE: unlink },
  "/api/creations/*/publish": { POST: publishCreation },
  "/api/creations/*/withdraw": { POST: withdrawCreation },
  "/api/iq": { GET: getIq, POST: openTest },
  "/api/iq/*/start": { POST: startPuzzle },
  "/api/iq/*/pause": { POST: pausePuzzle },
  "/api/iq/*/answer": { POST: answerPuzzle },
  "/api/community/*/start": { POST: startCommunity },
  "/api/community/*/solve": { POST: solveCommunity },
  "/api/community/*/report": { POST: reportCommunity },
  ...ADMIN_ROUTES,
};

/** The routes that need a session (or the admin); undefined for any other path. */
export async function playRoute(
  request: Request,
  env: Env,
): Promise<Response | undefined> {
  const { pathname, searchParams } = new URL(request.url);
  const parts = pathname.split("/");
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
  const asAdmin =
    Object.hasOwn(ADMIN_ROUTES, path) && searchParams.get("as") === ADMIN_OWNER;
  const player = asAdmin
    ? (await isAdmin(request, env)) && ADMIN
    : await sessionPlayer(request, env);
  if (!player) return json({ error: "no-session" }, 401, NO_STORE);
  return handler({ request, env, player, id });
}
