import { adminRoute } from "./admin.ts";
import { json } from "./api.ts";

const route = async (request: Request, env: Env): Promise<Response> => {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/health" && request.method === "GET") {
    return json({ ok: true });
  }
  return (await adminRoute(request, env)) ?? json({ error: "not-found" }, 404);
};

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch {
      // Never leak details.
      return json({ error: "internal-error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
