import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, it } from "vitest";
import { readVerdicts, verdictRoute } from "../../scripts/verdicts.ts";

// On a temporary root: verdicts/ is the committed record.

const LEVELS = fileURLToPath(new URL("../../levels", import.meta.url));
const boardOf = (path: string) =>
  JSON.parse(readFileSync(join(LEVELS, path), "utf8")).data;
const board = boardOf("trail/t-e01.json");
const other = boardOf("trail/t-m01.json");
const good = {
  type: "trail",
  id: "t-e01",
  label: "easy",
  verdict: "medium",
  data: board,
};

let root: string;
let server: Server;
let origin: string;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "brainful-verdicts-"));
  server = createServer((req, res) => verdictRoute(root, req, res));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterEach(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

const judge = async (change: object = {}, from = origin) =>
  (
    await fetch(origin.replace("localhost", "127.0.0.1"), {
      method: "POST",
      headers: { Origin: from, "Content-Type": "application/json" },
      body: JSON.stringify({ ...good, ...change }),
    })
  ).status;
const saved = () =>
  readVerdicts(root, "trail").map(({ at: _, ...verdict }) => verdict);

it("keeps a verdict with its board, also when the level gets another one", async () => {
  expect(await judge({ note: " slow start " })).toBe(200);
  expect(await judge({ data: other, verdict: "easy" })).toBe(200);
  const { type: _, ...kept } = good;
  expect(saved()).toEqual([
    { ...kept, note: "slow start" },
    { ...kept, data: other, verdict: "easy" },
  ]);
});

it("replaces a verdict only on the same board, seen with the same label", async () => {
  await judge();
  await judge({ label: null, verdict: "hard" });
  await judge({ verdict: "easy" });
  expect(saved().map((v) => [v.label, v.verdict])).toEqual([
    [null, "hard"],
    ["easy", "easy"],
  ]);
});

it("writes nothing for another site, an unknown type or a wrong board", async () => {
  expect(await judge({}, "http://localhost:1")).toBe(403);
  expect(await judge({ type: "../levels/trail" })).toBe(400);
  expect(await judge({ type: "toString" })).toBe(400);
  expect(await judge({ data: {} })).toBe(400);
  expect(await judge({ verdict: "too-hard" })).toBe(400);
  expect(existsSync(join(root, "verdicts"))).toBe(false);
});
