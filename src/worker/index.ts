import { adminRoute } from "./admin.ts";
import {
  clientKey,
  crossSite,
  json,
  logError,
  NO_STORE,
  notFound,
  wrongMethod,
} from "./api.ts";
import { callback, devLogin, providers, start } from "./auth.ts";
import { getLevel, listLevels } from "./catalogue.ts";
import { getCommunity, listCommunity } from "./community.ts";
import { difficulty } from "./difficulty.ts";
import { getDoor } from "./doors.ts";
import { board, stats, typeStats } from "./leaderboard.ts";
import { listReports, moderate } from "./moderation.ts";
import { passkeySignIn, signInOptions } from "./passkeys.ts";
import { listPictures, picture, removePicture } from "./pictures.ts";
import { playRoute } from "./play.ts";
import { playerPage } from "./players.ts";
import { logout, renewalCookie } from "./session.ts";
import { isPlayPage, sharePage } from "./share-page.ts";
import { monthPicks, own, site } from "./site.ts";
import { countPlay, countVisit, listVisits } from "./visits.ts";
import { voteLevel } from "./votes.ts";

const route = async (request: Request, env: Env): Promise<Response> => {
  const { pathname } = new URL(request.url);
  const { method } = request;

  // Before anything else, the 405s included.
  if (method !== "GET") {
    const blocked = crossSite(request, env);
    if (blocked) return blocked;
  }

  if (pathname === "/api/health") {
    return method === "GET" ? json({ ok: true }) : wrongMethod("GET");
  }
  // Before the limit: a page of a leaderboard can show 50 of them.
  const pictureName = /^\/api\/pictures\/([^/]+)$/.exec(pathname)?.[1];
  if (pictureName) {
    return method === "GET"
      ? picture(request, env, pictureName)
      : wrongMethod("GET");
  }
  if (!(await env.API_CALLS.limit({ key: clientKey(request) })).success) {
    return json({ error: "too-many" }, 429);
  }
  if (pathname === "/api/stats") {
    return method === "GET" ? stats(request, env) : wrongMethod("GET");
  }
  if (pathname === "/api/type-stats") {
    return method === "GET" ? typeStats(request, env) : wrongMethod("GET");
  }
  if (pathname === "/api/difficulty") {
    return method === "GET" ? difficulty(request, env) : wrongMethod("GET");
  }
  if (pathname === "/api/levels") {
    return method === "GET" ? listLevels(request, env) : wrongMethod("GET");
  }
  if (pathname === "/api/site") {
    return method === "GET" ? site(request, env) : wrongMethod("GET");
  }
  if (pathname === "/api/picks") {
    return method === "GET" ? monthPicks(request, env) : wrongMethod("GET");
  }
  if (pathname === "/api/own") {
    return method === "POST" ? own(request, env) : wrongMethod("POST");
  }
  const levelId = /^\/api\/levels\/([^/]+)$/.exec(pathname)?.[1];
  if (levelId) {
    return method === "GET" ? getLevel(env, levelId) : wrongMethod("GET");
  }
  const boardName = /^\/api\/boards\/([a-z-]+)$/.exec(pathname)?.[1];
  if (boardName) {
    return method === "GET"
      ? board(request, env, boardName)
      : wrongMethod("GET");
  }
  // Before playRoute, which lets no guest in; it has the longer paths.
  if (pathname === "/api/community") {
    return method === "GET" ? listCommunity(request, env) : wrongMethod("GET");
  }
  const communityId = /^\/api\/community\/([^/]+)$/.exec(pathname)?.[1];
  if (communityId) {
    return method === "GET"
      ? getCommunity(request, env, communityId)
      : wrongMethod("GET");
  }
  const playerId = /^\/api\/players\/([^/]+)$/.exec(pathname)?.[1];
  if (playerId) {
    return method === "GET"
      ? playerPage(request, env, playerId)
      : wrongMethod("GET");
  }
  const door = /^\/api\/doors\/([^/]+)$/.exec(pathname)?.[1];
  if (door) {
    return method === "GET" ? getDoor(request, env, door) : wrongMethod("GET");
  }
  // Also before playRoute: guests count too.
  if (pathname === "/api/visits") {
    return method === "POST" ? countVisit(request, env) : wrongMethod("POST");
  }
  if (pathname === "/api/plays") {
    return method === "POST" ? countPlay(request, env) : wrongMethod("POST");
  }
  if (pathname === "/api/votes") {
    return method === "POST" ? voteLevel(request, env) : wrongMethod("POST");
  }
  if (pathname === "/api/admin/visits") {
    return method === "GET" ? listVisits(request, env) : wrongMethod("GET");
  }
  if (pathname === "/api/admin/reports") {
    return method === "GET" ? listReports(request, env) : wrongMethod("GET");
  }
  const moderated = /^\/api\/admin\/creations\/([^/]+)$/.exec(pathname)?.[1];
  if (moderated) {
    return method === "POST"
      ? moderate(request, env, moderated)
      : wrongMethod("POST");
  }
  if (pathname === "/api/admin/pictures") {
    return method === "GET" ? listPictures(request, env) : wrongMethod("GET");
  }
  const unwanted = /^\/api\/admin\/pictures\/([^/]+)$/.exec(pathname)?.[1];
  if (unwanted) {
    return method === "DELETE"
      ? removePicture(request, env, unwanted)
      : wrongMethod("DELETE");
  }
  if (pathname === "/api/auth/logout") {
    return method === "POST" ? logout(request, env) : wrongMethod("POST");
  }
  if (pathname === "/api/auth/providers") {
    return method === "GET" ? providers(env) : wrongMethod("GET");
  }
  if (pathname === "/api/auth/dev") {
    return method === "POST" ? devLogin(request, env) : notFound();
  }
  const passkey = /^\/api\/auth\/passkey(\/options)?$/.exec(pathname);
  if (passkey) {
    if (method !== "POST") return wrongMethod("POST");
    // Anybody can ask, and each call writes: a tighter limit of its own.
    if (!(await env.SIGN_INS.limit({ key: clientKey(request) })).success) {
      return json({ error: "too-many" }, 429, NO_STORE);
    }
    return passkey[1]
      ? signInOptions(request, env)
      : passkeySignIn(request, env);
  }
  const oauth = /^\/api\/auth\/([a-z]+)\/(start|callback)$/.exec(pathname);
  if (oauth) {
    const [, provider = "", step] = oauth;
    if (method !== "GET") return wrongMethod("GET");
    return step === "start"
      ? start(env, provider)
      : callback(request, env, provider);
  }
  return (
    (await playRoute(request, env)) ??
    (await adminRoute(request, env)) ??
    notFound()
  );
};

export default {
  async fetch(request: Request, env: Env) {
    try {
      // A page, so none of the API's rules, and no limit of calls.
      if (isPlayPage(request)) return await sharePage(request, env);
      const res = await route(request, env);
      const cookie = renewalCookie(request);
      if (!cookie || res.headers.has("Set-Cookie")) return res;
      const renewed = new Response(res.body, res);
      renewed.headers.set("Set-Cookie", cookie);
      return renewed;
    } catch (e) {
      logError(e); // never in the answer
      return json({ error: "internal-error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
