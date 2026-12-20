// Every /api/* response goes through here.
const json = (
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response =>
  Response.json(body, {
    status,
    headers: {
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });

const route = (request: Request): Response => {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/health" && request.method === "GET") {
    return json({ ok: true });
  }
  return json({ error: "not-found" }, 404);
};

export default {
  fetch(request) {
    try {
      return route(request);
    } catch {
      // Never leak details.
      return json({ error: "internal-error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
