/**
 * JSON with every object's keys sorted: the same text for the same board, in
 * whatever order its keys came. Give it what the type's schema parsed.
 */
export const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    typeof v === "object" && v !== null && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : v,
  );
