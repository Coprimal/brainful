// Publishing writes level files, so it only ever runs here on a temporary
// root: a level committed to levels/ can never be deleted again.
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkLevel } from "../../scripts/check-level.ts";
import { readLevelFiles } from "../../scripts/level-files.ts";
import {
  newLevelId,
  publishLevel,
  publishRoute,
} from "../../scripts/publish-level.ts";
import { LEVEL_ID } from "../../src/core/level-id.ts";
import { registry } from "../../src/core/registry.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

let root: string;

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const written = () =>
  readdirSync(join(root, "levels"), { recursive: true }).map(String).sort();

// The easy trail, number 1 of 3, is taken out: a good board to publish.
const { data: board, difficulty } = read(join(ROOT, "levels/trail/t-e01.json"));
const good = { type: "trail", data: board, difficulty };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "brainful-publish-"));
  for (const type of ["trail", "nonogram"]) {
    cpSync(join(ROOT, "levels", type), join(root, "levels", type), {
      recursive: true,
    });
  }
  rmSync(join(root, "levels/trail/t-e01.json"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("newLevelId", () => {
  it("fits LEVEL_ID for every type a level can be made of", () => {
    const types = Object.entries(registry).filter(([, t]) => "creatable" in t);
    expect(types.length).toBeGreaterThan(0);
    for (const [type] of types) expect(newLevelId(type)).toMatch(LEVEL_ID);
  });
});

describe("publishLevel", () => {
  it("writes a good level once", () => {
    const before = written();
    const result = publishLevel(root, good);
    if (!result.ok) throw new Error(JSON.stringify(result));
    expect(result.no).toBe(4); // after the highest one, 3

    const { id } = result;
    const found = readLevelFiles(root).find((l) => l.file.id === id);
    const path = join(root, "levels", "trail", `${id}.json`);
    expect(found?.path).toBe(path);
    const raw = read(path);
    expect(Object.keys(raw)).toEqual([
      "id",
      "type",
      "difficulty",
      "credit",
      "data",
    ]);
    expect(raw).toEqual({
      ...good,
      id,
      credit: { name: "Brainful" },
      data: { ...board, walls: [] }, // as the schema parsed it
    });
    expect(readFileSync(path, "utf8")).toBe(
      `${JSON.stringify(raw, null, 2)}\n`,
    );
    expect(found && checkLevel(found.file, raw)).toEqual([]);

    const { w, h, clues } = board;
    const again = { ok: false, reason: "duplicate", id, no: 4 };
    expect(publishLevel(root, good)).toEqual(again);
    expect(publishLevel(root, { ...good, data: { clues, h, w } })).toEqual(
      again,
    );
    expect(written()).toEqual([...before, `trail/${id}.json`].sort());
  });

  it("names the numbered level a board equals", () => {
    const { data, no } = read(join(root, "levels/trail/t-h01.json"));
    expect(publishLevel(root, { ...good, data })).toEqual({
      ok: false,
      reason: "duplicate",
      id: "t-h01",
      no,
    });
  });

  it("makes the type's folder when it is missing", () => {
    rmSync(join(root, "levels/trail"), { recursive: true });
    expect(publishLevel(root, good)).toMatchObject({ ok: true, no: 1 });
  });

  const twoWays = {
    w: 4,
    h: 4,
    clues: [
      { x: 0, y: 0, n: 1 },
      { x: 3, y: 0, n: 2 },
    ],
  };
  // Colored like a chessboard, a path through 9 cells starts on a corner's
  // color; this one does not.
  const noWay = {
    w: 3,
    h: 3,
    clues: [
      { x: 1, y: 0, n: 1 },
      { x: 2, y: 2, n: 2 },
    ],
  };
  const ones = [[1], [1], [1], [1]];
  const manyGrids = { w: 4, h: 4, rows: ones, cols: ones };
  const closed = Object.entries(registry).find(([, t]) => !("creatable" in t));
  it.each([
    ["two solutions", { ...good, data: twoWays }, "exactly one solution"],
    ["no solution", { ...good, data: noWay }, "got: none"],
    [
      "many solutions",
      { ...good, type: "nonogram", data: manyGrids },
      "got: multiple",
    ],
    ["a board the schema refuses", { ...good, data: { w: 4 } }, "h: "],
    ["an unknown type", { ...good, type: "nope" }, "no level can be made"],
    ["a path as the type", { ...good, type: "../x" }, "no level can be made"],
    [
      "a type nobody can make",
      { ...good, type: closed?.[0] ?? "" },
      "no level can be made",
    ],
    [
      "another difficulty than its rating",
      { ...good, difficulty: "hard" as const },
      "the level is easy, but its author was shown hard",
    ],
  ])("writes nothing for %s", (_, body, message) => {
    const before = written();
    expect(publishLevel(root, body)).toEqual({
      ok: false,
      reason: "invalid",
      message: expect.stringContaining(message),
    });
    expect(written()).toEqual(before);
    expect(readdirSync(root)).toEqual(["levels"]);
  });
});

describe("POST /dev/levels", () => {
  let server: Server;
  let origin: string;
  const wrote = vi.fn();

  beforeEach(async () => {
    wrote.mockClear();
    server = createServer((req, res) => publishRoute(root, req, res, wrote));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    origin = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  afterEach(() => {
    server.close();
    vi.restoreAllMocks();
  });

  /** A header given as "" is left out. */
  async function post(
    body: string,
    headers: Record<string, string> = {},
    method = "POST",
  ) {
    const all = {
      Origin: origin,
      "Content-Type": "application/json",
      ...headers,
    };
    const res = await fetch(origin.replace("localhost", "127.0.0.1"), {
      method,
      headers: Object.entries(all).filter(([, value]) => value),
      body: new TextEncoder().encode(body), // text would bring its own type
    });
    const answer: { ok?: boolean } = JSON.parse(await res.text());
    return { status: res.status, body: answer };
  }

  it("writes one file for two requests at the same time", async () => {
    const before = written();
    const text = JSON.stringify(good);
    const answers = await Promise.all([post(text), post(text)]);
    expect(answers.map((a) => a.status)).toEqual([200, 200]);
    expect(answers.map((a) => a.body.ok).sort()).toEqual([false, true]);
    expect(written()).toHaveLength(before.length + 1);
    expect(wrote).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["another origin", { Origin: "http://localhost:1" }, "POST", 403],
    ["no origin", { Origin: "" }, "POST", 403],
    ["a form", { "Content-Type": "text/plain" }, "POST", 415],
    ["no content type", { "Content-Type": "" }, "POST", 415],
    ["another method", {}, "PUT", 405],
  ])("refuses %s", async (_, headers, method, status) => {
    const before = written();
    const answer = await post(JSON.stringify(good), headers, method);
    expect(answer.status).toBe(status);
    expect(written()).toEqual(before);
    expect(wrote).not.toHaveBeenCalled();
  });

  it("refuses a body that is too large, or not a level", async () => {
    const large = JSON.stringify({ ...good, pad: "x".repeat(16 * 1024) });
    expect((await post(large)).status).toBe(413);
    expect((await post("{")).status).toBe(400);
    expect((await post("{}")).status).toBe(400);
  });

  it("answers 500 without a path when something breaks", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    rmSync(join(root, "levels"), { recursive: true });
    expect(await post(JSON.stringify(good))).toEqual({
      status: 500,
      body: { error: "internal-error" },
    });
    expect(log).toHaveBeenCalledOnce();
  });
});
