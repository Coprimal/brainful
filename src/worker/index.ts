import { adminRoute } from "./admin.ts";
import { crossSite, json, logError, notFound, wrongMethod } from "./api.ts";
import { callback, devLogin, start } from "./auth.ts";
import { logout, me, renewalCookie } from "./session.ts";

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
  if (pathname === "/api/me") {
    return method === "GET" ? me(request, env) : wrongMethod("GET");
  }
  if (pathname === "/api/auth/logout") {
    return method === "POST" ? logout(request, env) : wrongMethod("POST");
  }
  if (pathname === "/api/auth/dev") {
    return method === "POST" ? devLogin(request, env) : notFound();
  }
  const oauth = /^\/api\/auth\/([a-z]+)\/(start|callback)$/.exec(pathname);
  if (oauth) {
    const [, provider = "", step] = oauth;
    if (method !== "GET") return wrongMethod("GET");
    return step === "start"
      ? start(env, provider)
      : callback(request, env, provider);
  }
  return (await adminRoute(request, env)) ?? notFound();
};

export default {
  async fetch(request: Request, env: Env) {
    try {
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
