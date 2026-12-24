// The admin's own levels go into levels/ from the dev server: the Vite plugin
// (level-data.ts) answers `POST /dev/levels` with this. Node only.
import { randomInt } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { z } from "zod";
import { utcDay } from "../src/core/day.ts";
import { Difficulty, type LevelFile } from "../src/core/level.ts";
import { levelType } from "../src/core/registry.ts";
import { boardKey, checkLevel, issues } from "./check-level.ts";
import { readLevelFiles, stamp } from "./level-files.ts";

const Publish = z.object({
  type: z.string(),
  data: z.unknown(),
  /** What the author was shown; the level gets the type's own rating. */
  difficulty: Difficulty,
});

export type Published =
  | { ok: true; id: string; no: number }
  | { ok: false; reason: "duplicate"; id: string; no: number }
  | { ok: false; reason: "invalid"; message: string };

const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

export function newLevelId(type: string): string {
  const chars = Array.from({ length: 6 }, () => ID_CHARS[randomInt(36)]);
  return `${type}-${chars.join("")}`;
}

const invalid = (message: string): Published => ({
  ok: false,
  reason: "invalid",
  message,
});

/**
 * Checks a level as `pnpm levels:check` does and writes it, without a number,
 * to levels/ under `root`. Synchronous, so two requests cannot both write the
 * same board.
 */
export function publishLevel(
  root: string,
  { type, data, difficulty: shown }: z.infer<typeof Publish>,
): Published {
  const lt = levelType(type);
  if (!lt?.creatable) return invalid("no level can be made of this type");
  const parsed = lt.schema.safeParse(data);
  if (!parsed.success) return invalid(issues(parsed.error));

  const files = readLevelFiles(root).map((l) => l.file);
  /** The number a level has, or the one `pnpm levels:stamp` would give it. */
  const numbered = (all: LevelFile[], id: string) => {
    const level = stamp(all, utcDay(Date.now())).find((l) => l.id === id);
    if (!level) throw new Error(`no level ${id}`);
    return { id, no: level.no };
  };
  const key = boardKey(type, parsed.data);
  const same = files.find((f) => boardKey(f.type, f.data) === key);
  if (same) {
    return { ok: false, reason: "duplicate", ...numbered(files, same.id) };
  }

  const rating = lt.rate?.(parsed.data) ?? "unrated";
  const level: LevelFile = {
    id: newLevelId(type),
    type,
    difficulty: rating === "unrated" ? shown : rating.difficulty,
    credit: { name: "Brainful" },
    data: parsed.data,
  };
  // With the data as it came, so a key the schema drops is named.
  const problems = checkLevel(level, { ...level, data });
  if (problems.length > 0) {
    return invalid(problems.map((p) => p.msg).join("; "));
  }
  if (rating === "unrated") return invalid("its difficulty cannot be rated");
  if (rating.difficulty !== shown) {
    return invalid(
      `the level is ${rating.difficulty}, but its author was shown ${shown}`,
    );
  }

  const answer = numbered([...files, level], level.id);
  const dir = join(root, "levels", type);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, `${level.id}.json`),
    `${JSON.stringify(level, null, 2)}\n`,
    { flag: "wx" },
  );
  return { ok: true, ...answer };
}

const MAX_BODY_BYTES = 16 * 1024; // as in the worker

/** The body, or null when it is too large (read to its end anyway). */
async function readBytes(req: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  return size > MAX_BODY_BYTES ? null : Buffer.concat(chunks);
}

function parseBody<T>(bytes: Buffer, schema: z.ZodType<T>): T | undefined {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return schema.safeParse(JSON.parse(text)).data;
  } catch {
    return;
  }
}

/**
 * Answers a POST that writes to the repository with what `act` returns; never
 * rejects. Only a page of this very dev server gets through.
 */
export async function devPost<T>(
  req: IncomingMessage,
  res: ServerResponse,
  schema: z.ZodType<T>,
  act: (body: T) => unknown,
): Promise<void> {
  const send = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
  };
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return send(405, { error: "method-not-allowed" });
    }
    // Not from the Host header: another site's name can point here.
    if (req.headers.origin !== `http://localhost:${req.socket.localPort}`) {
      return send(403, { error: "forbidden" });
    }
    const mime = req.headers["content-type"]?.split(";")[0]?.trim();
    if (mime?.toLowerCase() !== "application/json") {
      return send(415, { error: "unsupported-media-type" });
    }
    const bytes = await readBytes(req);
    if (bytes === null) return send(413, { error: "too-large" });
    const body = parseBody(bytes, schema);
    if (!body) return send(400, { error: "bad-request" });
    send(200, act(body));
  } catch (e) {
    console.error(e); // here only: the message may hold a path
    send(500, { error: "internal-error" });
  }
}

/** Answers a request to /dev/levels; never rejects. `wrote`: a file is new. */
export const publishRoute = (
  root: string,
  req: IncomingMessage,
  res: ServerResponse,
  wrote: () => void,
): Promise<void> =>
  devPost(req, res, Publish, (body) => {
    const result = publishLevel(root, body);
    if (result.ok) wrote();
    return result;
  });
