// Runs the rows of ../rows.ts at Cloudflare, so that their CPU time can be read
// there. ../cpu.ts sends the inputs in parts, then asks for the rows:
//   POST /?put=<name>&part=<i>&of=<n>&mode=json|text   a part of an input
//   POST /?run=<row>&size=<size>                       a row's digest
//   POST /?run=spin&n=<number>                         a plain loop
// Anything else is a 404. It knows only its requests and its own memory: another
// isolate has none of the inputs and says so with a 409.
import { type Inputs, inputName, rows, SIZES, spin } from "../rows.ts";

/** The longest body of a part, as ../cpu.ts cuts them. */
const MOST = new Map([
  ["json", 256 * 1024],
  ["text", 1024 * 1024],
]);
const MOST_PARTS = 20;

/** The names of the inputs: no other one is kept. */
const NAMES = new Set(
  Object.values(rows).flatMap(({ needs }) =>
    SIZES.flatMap((size) => needs.map((need) => inputName(need, size))),
  ),
);

/** `whole` once every part is here; the parts are gone then. */
type Held = { of: number; parts: Map<number, unknown>; whole?: unknown };
const held = new Map<string, Held>();

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Lists one after the other, objects field by field; changes `a`. */
function joined(a: unknown, b: unknown): unknown {
  if (Array.isArray(a) && Array.isArray(b)) {
    for (const item of b) a.push(item);
    return a;
  }
  if (!isObject(a) || !isObject(b)) return b;
  for (const [key, value] of Object.entries(b)) {
    a[key] = Object.hasOwn(a, key) ? joined(a[key], value) : value;
  }
  return a;
}

const nothing = () => new Response("Not found", { status: 404 });

/** A whole number from the query, or NaN. */
const numberOf = (text: string | null) =>
  text && /^\d{1,12}$/.test(text) ? Number(text) : Number.NaN;

async function put(name: string, query: URLSearchParams, request: Request) {
  const part = numberOf(query.get("part"));
  const of = numberOf(query.get("of"));
  const mode = query.get("mode") ?? "";
  const most = MOST.get(mode);
  if (!NAMES.has(name) || !most || !(part < of && of <= MOST_PARTS)) {
    return nothing();
  }
  const body = await request.text();
  if (body.length > most) return nothing();

  let input = held.get(name);
  if (input?.of !== of) {
    input = { of, parts: new Map() };
    held.set(name, input);
  }
  if (input.whole === undefined) {
    input.parts.set(part, mode === "json" ? JSON.parse(body) : body);
    if (input.parts.size === of) {
      const parts = Array.from({ length: of }, (_, i) => input.parts.get(i));
      // `join` gives one flat text, which a row need not put together first.
      input.whole = mode === "json" ? parts.reduce(joined) : parts.join("");
      input.parts.clear();
    }
  }
  return Response.json({ name, part, isWhole: input.whole !== undefined });
}

function run(name: string, query: URLSearchParams) {
  if (name === "spin") {
    const n = numberOf(query.get("n"));
    return n > 0 ? Response.json({ x: spin(n) }) : nothing();
  }
  const size = SIZES.find((s) => s === query.get("size"));
  if (!size || !Object.hasOwn(rows, name)) return nothing();
  const { needs, run } = rows[name];
  const inputs = needs.map((need) => {
    const input = inputName(need, size);
    return { need, input, whole: held.get(input)?.whole };
  });
  const missing = inputs.filter(({ whole }) => whole === undefined);
  if (missing.length > 0) {
    const names = missing.map(({ input }) => input);
    return Response.json({ missing: names }, { status: 409 });
  }
  const given = Object.fromEntries(
    inputs.map(({ need, whole }) => [need, whole]),
  ) as Inputs;
  return Response.json(run(given));
}

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname, searchParams: query } = new URL(request.url);
    if (request.method !== "POST" || pathname !== "/") return nothing();
    const input = query.get("put");
    const row = query.get("run");
    try {
      if (input !== null) return await put(input, query, request);
      return row === null ? nothing() : run(row, query);
    } catch (e) {
      // Its own status: a bug here is not a request that was cut off.
      return Response.json({ error: String(e) }, { status: 500 });
    }
  },
};
