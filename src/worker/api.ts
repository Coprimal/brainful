// Every /api/* response goes through here.
export const json = (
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
