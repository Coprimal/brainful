// scripts/check-levels.ts is the gate for level content. It runs here as a
// subprocess on a temp copy of the parts of the repo it reads (ROOT comes from
// the script's location); the repo itself is never written.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT = realpathSync.native(
  fileURLToPath(new URL("../..", import.meta.url)),
);

let tmp: string;
let n = 0;

beforeAll(() => {
  tmp = mkdtempSync(join(realpathSync.native(tmpdir()), "brainful-check-"));
});

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
});

/** A fresh copy of what the checker reads; returns its root. */
function fixture(): string {
  const dir = join(tmp, `repo-${n++}`);
  for (const part of ["scripts", "src/core", "levels"]) {
    cpSync(join(ROOT, part), join(dir, part), { recursive: true });
  }
  writeFileSync(join(dir, "package.json"), '{"type":"module"}\n');
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"), "dir");
  return dir;
}

/** process.env without anything that could change the result. */
function env(dir: string, extra: Record<string, string> = {}) {
  const e: NodeJS.ProcessEnv = { ...process.env };
  for (const k of [
    "CI",
    "BASE_REF",
    "BASE_MANIFEST_FILE",
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
  ]) {
    delete e[k];
  }
  return {
    ...e,
    INIT_CWD: dir,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CEILING_DIRECTORIES: tmp,
    ...extra,
  };
}

function check(dir: string, extra: Record<string, string> = {}) {
  return spawnSync(
    process.execPath,
    [join(dir, "scripts", "check-levels.ts")],
    { cwd: dir, env: env(dir, extra), encoding: "utf8" },
  );
}

function git(dir: string, args: string[]): void {
  const r = spawnSync(
    "git",
    ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
    { cwd: dir, env: env(dir), encoding: "utf8" },
  );
  expect(r.status, r.stderr).toBe(0);
}

/** git init + one commit of levels/. */
function commitBase(dir: string): void {
  git(dir, ["init", "-q"]);
  git(dir, ["add", "levels"]);
  git(dir, ["commit", "-q", "--no-verify", "--no-gpg-sign", "-m", "base"]);
}

/** Writes the copy's manifest: one [type, ids] pair per track. */
function tracks(dir: string, list: [string, string[]][]): void {
  const raw = { tracks: list.map(([type, levels]) => ({ type, levels })) };
  writeFileSync(
    join(dir, "levels", "manifest.json"),
    `${JSON.stringify(raw, null, 2)}\n`,
  );
}

let nextNo = 100;

/**
 * Writes a copy of t-e01 as levels/trail/<id>.json with a fresh `no`, with
 * `change` applied.
 */
function trail(
  dir: string,
  id: string,
  change: Record<string, unknown> = {},
): void {
  const from = join(dir, "levels", "trail", "t-e01.json");
  const raw = JSON.parse(readFileSync(from, "utf8"));
  const level = { ...raw, id, no: nextNo++, ...change };
  writeFileSync(
    join(dir, "levels", "trail", `${id}.json`),
    `${JSON.stringify(level, null, 2)}\n`,
  );
}

describe("levels:check", () => {
  it("passes the real levels", () => {
    const r = check(fixture());
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/levels:check: OK \(\d+ levels/);
  });

  it("never prints a line starting with :: for a hostile key", () => {
    const dir = fixture();
    const path = join(dir, "levels", "trail", "t-e01.json");
    const raw = JSON.parse(readFileSync(path, "utf8"));
    raw.data["a\n::error::pwned"] = 1;
    writeFileSync(path, JSON.stringify(raw));
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("a?::error::pwned");
    for (const line of `${r.stdout}\n${r.stderr}`.split(/\r?\n/)) {
      expect(line.startsWith("::")).toBe(false);
    }
  });

  it("fails a data key the schema does not know", () => {
    const dir = fixture();
    const path = join(dir, "levels", "trail", "t-e01.json");
    const raw = JSON.parse(readFileSync(path, "utf8"));
    raw.data.extra = 1;
    writeFileSync(path, JSON.stringify(raw));
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("levels/trail/t-e01.json");
  });

  it("fails a level with two solutions", () => {
    const dir = fixture();
    const data = {
      w: 4,
      h: 4,
      clues: [
        { x: 0, y: 0, n: 1 },
        { x: 3, y: 0, n: 2 },
      ],
    };
    trail(dir, "t-two1", { difficulty: "hard", data });
    tracks(dir, [["trail", ["t-e01", "t-m01", "t-h01", "t-two1"]]]);
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("levels/trail/t-two1.json: [unique]");
    expect(r.stderr).toContain("multiple");
  });

  it("fails two levels of one type with the same no", () => {
    const dir = fixture();
    trail(dir, "t-h02", { difficulty: "hard", no: 2 });
    tracks(dir, [["trail", ["t-e01", "t-m01", "t-h01", "t-h02"]]]);
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      'levels/trail/t-m01.json: [unique-no] no 2 of type "trail" is also used by levels/trail/t-h02.json',
    );
  });

  it("fails a timeLimit on a type that does not allow one", () => {
    const dir = fixture();
    const path = join(dir, "levels", "blocks", "k-e01.json");
    const raw = JSON.parse(readFileSync(path, "utf8"));
    // In the envelope's range (30..3600), so only the type rule rejects it.
    raw.timeLimit = 60;
    writeFileSync(path, JSON.stringify(raw));
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      'levels/blocks/k-e01.json: [time-limit] type "blocks" does not allow timeLimit',
    );
  });
});

describe("levels:check tracks", () => {
  it("fails a difficulty that decreases along a track", () => {
    const dir = fixture();
    trail(dir, "t-bad1", { difficulty: "easy" });
    tracks(dir, [["trail", ["t-e01", "t-m01", "t-h01", "t-bad1"]]]);
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      '[difficulty-order] track "trail": "t-bad1" (difficulty easy) comes after "t-h01" (difficulty hard)',
    );
  });

  it("fails a level in a track of another type", () => {
    const dir = fixture();
    tracks(dir, [
      ["trail", ["t-e01", "t-m01"]],
      ["other", ["t-h01"]],
    ]);
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      'levels/trail/t-h01.json: [track] in track "other" but its type is "trail"',
    );
  });
});

describe("levels:check base", () => {
  it("fails a reorder or a removal inside a track against the base", () => {
    const dir = fixture();
    commitBase(dir);
    expect(check(dir, { BASE_REF: "HEAD" }).status).toBe(0);

    tracks(dir, [["trail", ["t-m01", "t-e01", "t-h01"]]]);
    const reorder = check(dir, { BASE_REF: "HEAD" });
    expect(reorder.status).toBe(1);
    expect(reorder.stderr).toContain('[base-order] track "trail"');

    rmSync(join(dir, "levels", "trail", "t-h01.json"));
    tracks(dir, [["trail", ["t-e01", "t-m01"]]]);
    const removal = check(dir, { BASE_REF: "HEAD" });
    expect(removal.status).toBe(1);
    expect(removal.stderr).toContain(
      '[base-removed] level "t-h01" was removed',
    );
  });

  it("passes a level inserted before an existing one", () => {
    const dir = fixture();
    commitBase(dir);
    trail(dir, "t-new1");
    // Every real track stays; the new level goes first in the trail track.
    const real: { tracks: { type: string; levels: string[] }[] } = JSON.parse(
      readFileSync(join(dir, "levels", "manifest.json"), "utf8"),
    );
    tracks(
      dir,
      real.tracks.map(({ type, levels }) => [
        type,
        type === "trail" ? ["t-new1", ...levels] : levels,
      ]),
    );
    const count = real.tracks.reduce((n, t) => n + t.levels.length, 1);
    const r = check(dir, { BASE_REF: "HEAD" });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain(`OK (${count} levels`);
  });

  it("fails in CI without BASE_REF", () => {
    const dir = fixture();
    commitBase(dir);
    const r = check(dir, { CI: "1" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("BASE_REF: [base] is required when CI is set");
  });

  it("checks an old-format base only for removed IDs", () => {
    const dir = fixture();
    const old = (ids: string[]) =>
      writeFileSync(join(dir, "old.json"), JSON.stringify({ levels: ids }));
    old(["t-e01", "t-m01", "t-h01"]);
    const r = check(dir, { BASE_MANIFEST_FILE: "old.json" });
    expect(r.status, r.stderr).toBe(0);

    old(["t-e01", "t-m01", "t-h01", "t-gone"]);
    const missing = check(dir, { BASE_MANIFEST_FILE: "old.json" });
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain(
      '[base-removed] level "t-gone" was removed',
    );
  });
});
