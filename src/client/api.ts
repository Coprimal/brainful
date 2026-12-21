// Calls to the worker's API. The answers are checked where they are used.

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

export type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
export type Api = (
  method: Method,
  path: string,
  body?: unknown,
) => Promise<unknown>;

const TIMEOUT_MS = 15_000;

/** The JSON answer; throws an `HttpError`, or fetch's error when offline. */
export const api: Api = async (method, path, body = {}) => {
  const res = await fetch(path, {
    method,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...(method === "GET"
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (!res.ok) throw new HttpError(res.status);
  return res.json();
};

export const isStatus = (e: unknown, status: number): boolean =>
  e instanceof HttpError && e.status === status;

/** Worth another try: offline, busy, or in the way of another request. */
const passes = (e: unknown) =>
  !(e instanceof HttpError) ||
  e.status === 409 ||
  e.status === 429 ||
  e.status >= 500;

export const sleep = (ms: number): Promise<void> =>
  new Promise((done) => setTimeout(done, ms));

/** Runs until it works: `tries` times, 1 s, 2 s, 4 s ... apart. */
export async function retry<T>(
  run: () => Promise<T>,
  options: {
    tries: number;
    wait(ms: number): Promise<void>;
    /** False: no longer wanted. */
    live?(): boolean;
  },
): Promise<T> {
  const { tries, wait, live = () => true } = options;
  for (let n = 1; ; n++) {
    try {
      return await run();
    } catch (e) {
      if (n >= tries || !passes(e)) throw e;
      await wait(500 * 2 ** n);
      if (!live()) throw e;
    }
  }
}
