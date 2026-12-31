// scripts/check-levels.ts is the gate for level content. It runs here as a
// subprocess on a temp copy of the parts of the repo it reads (ROOT comes from
// the script's location); the repo itself is never written.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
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

const DOORS = "src/core/door-order.json";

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

/** git init + one commit of levels/ and the doors. */
function commitBase(dir: string): void {
  git(dir, ["init", "-q"]);
  git(dir, ["add", "levels", DOORS]);
  git(dir, ["commit", "-q", "--no-verify", "--no-gpg-sign", "-m", "base"]);
}

let nextNo = 100;

const file = (dir: string, id: string) =>
  join(dir, "levels", "trail", `${id}.json`);

/** Rewrites levels/trail/<id>.json with `change` applied (undefined drops). */
function edit(dir: string, id: string, change: Record<string, unknown>): void {
  const raw = JSON.parse(readFileSync(file(dir, id), "utf8"));
  writeFileSync(
    file(dir, id),
    `${JSON.stringify({ ...raw, ...change }, null, 2)}\n`,
  );
}

/**
 * Writes a copy of t-e01 as `id` with a fresh `no`, with `change` applied. Its
 * board is mirrored, left to right or top to bottom by turns: no duplicate.
 */
function trail(
  dir: string,
  id: string,
  change: Record<string, unknown> = {},
): void {
  cpSync(file(dir, "t-e01"), file(dir, id));
  const { data } = JSON.parse(readFileSync(file(dir, id), "utf8"));
  const no = nextNo++;
  for (const clue of data.clues) {
    if (no % 2) clue.x = data.w - 1 - clue.x;
    else clue.y = data.h - 1 - clue.y;
  }
  edit(dir, id, { id, no, data, ...change });
}

function stampLevels(dir: string) {
  return spawnSync(
    process.execPath,
    [join(dir, "scripts", "stamp-levels.ts")],
    { cwd: dir, env: env(dir), encoding: "utf8" },
  );
}

describe("levels:check", () => {
  it("passes the real levels", () => {
    const r = check(fixture());
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/levels:check: OK \(\d+ levels/);
  });

  it("passes a trail with an empty list of walls, as CONTRIBUTING has it", () => {
    const dir = fixture();
    const { data } = JSON.parse(readFileSync(file(dir, "t-e01"), "utf8"));
    edit(dir, "t-e01", { data: { ...data, walls: [] } });
    const r = check(dir);
    expect(r.status, r.stderr).toBe(0);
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

  it("only tells when a label is not the estimate's", () => {
    const dir = fixture();
    const path = join(dir, "levels", "stroke", "o-e01.json");
    const easy = readFileSync(path, "utf8");
    const about = () => {
      const r = check(dir);
      expect(r.status, r.stderr).toBe(0);
      return r.stderr.split("\n").filter((l) => l.includes("o-e01.json"));
    };
    expect(about()).toEqual([]);
    writeFileSync(path, easy.replace('"easy"', '"hard"'));
    expect(about()).toEqual([
      "notice: levels/stroke/o-e01.json is hard, its type's estimate says easy (7 lines to draw)",
    ]);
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
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("levels/trail/t-two1.json: [unique]");
    expect(r.stderr).toContain("multiple");
  });

  it("refuses an easy level that needs a guess", () => {
    const dir = fixture();
    const path = join(dir, "levels/fence/f-h01.json");
    const hard = readFileSync(path, "utf8");
    writeFileSync(path, hard.replace('"hard"', '"easy"'));
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("levels/fence/f-h01.json: [too-hard]");
  });

  // The check stands before the one for a single solution, which ends early.
  it.each(["", 'export const unique = () => "unique" as const;\n'])(
    "fails a 3D level that hides what the player needs %#",
    (more) => {
      const dir = fixture();
      const type = join(dir, "src", "core", "types", "climb.ts");
      writeFileSync(type, readFileSync(type, "utf8") + more);
      const put = (id: string, data: unknown) => {
        const path = join(dir, "levels", "climb", `${id}.json`);
        const raw = JSON.parse(readFileSync(path, "utf8"));
        writeFileSync(path, JSON.stringify({ ...raw, data }));
      };
      // The way leads through a pit, which no side shows.
      put("cl-h01", {
        ground: ["1111", "3011", "1111"],
        items: ["....", "F...", "SB.."],
      });
      // Good for a harder level: only the first view hides something.
      const front = {
        ground: ["0000", "0000", "0200"],
        items: ["...S", "..B.", ".F.."],
      };
      put("cl-e01", front);
      put("cl-m01", {
        ground: [...front.ground, "0000"],
        items: [...front.items, "...."],
      });
      const r = check(dir);
      expect(r.status).toBe(1);
      const hidden = r.stderr.split("\n").filter((l) => l.includes("[hidden]"));
      expect(hidden).toEqual([
        expect.stringContaining("levels/climb/cl-e01.json: [hidden] an easy"),
        expect.stringContaining("levels/climb/cl-h01.json: [hidden] a cell"),
      ]);
    },
  );

  it("fails a level that does not need what its type is about", () => {
    const dir = fixture();
    const type = join(dir, "src", "core", "types", "climb.ts");
    // Only the level with this many rows can do without.
    const rows = (id: string) =>
      JSON.parse(
        readFileSync(join(dir, "levels", "climb", `${id}.json`), "utf8"),
      ).data.ground.length as number;
    writeFileSync(
      type,
      `${readFileSync(type, "utf8")}
export const idle = (data: unknown) =>
  (data as { ground: string[] }).ground.length === ${rows("cl-h01")};
`,
    );
    expect(rows("cl-e01")).not.toBe(rows("cl-h01"));
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("levels/climb/cl-h01.json: [idle]");
    expect(r.stderr).not.toContain("levels/climb/cl-e01.json");
  });

  it("fails a level its type finds unfair", () => {
    const dir = fixture();
    const folder = join(dir, "levels", "acorn");
    mkdirSync(folder, { recursive: true });
    // It can be won, but the gem hangs right over the basket.
    const level = {
      id: "ac-flaw1",
      type: "acorn",
      difficulty: "medium",
      prompt: { en: "Drop it.", vi: "Thả nó." },
      credit: { name: "Brainful" },
      data: {
        ropes: [[180, 60, 100]],
        rings: [],
        bubbles: [],
        fans: [],
        gems: [[180, 300]],
        basket: [180, 330],
        solution: [[0, "c0"]],
      },
    };
    writeFileSync(join(folder, "ac-flaw1.json"), JSON.stringify(level));
    const r = check(dir);
    expect(r.status).toBe(1);
    const lines = r.stderr.split("\n").filter((l) => l.includes("ac-flaw1"));
    expect(lines).toEqual([
      "  levels/acorn/ac-flaw1.json: [flaw] the gem at 180,300 and the basket at 180,330 are less than 44 apart",
    ]);
  });

  it("fails a level its type cannot solve", () => {
    const dir = fixture();
    // The schema refuses a maze with no way out, so break `solution` instead.
    const path = join(dir, "src", "core", "types", "maze.ts");
    const src = readFileSync(path, "utf8");
    const head = /export function solution\([^)]*\)[^{]*\{/;
    expect(src).toMatch(head);
    writeFileSync(
      path,
      src.replace(head, (m) => `${m}\n  if (data) return null;`),
    );
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      "levels/maze/m-e01.json: [solvable] no solution found",
    );
  });

  it("fails two levels of one type with the same no", () => {
    const dir = fixture();
    trail(dir, "t-h02", { difficulty: "hard", no: 2 });
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      'levels/trail/t-m01.json: [unique-no] no 2 of type "trail" is also used by levels/trail/t-h02.json',
    );
  });

  it("fails a file with the id of a generated level", () => {
    const dir = fixture();
    trail(dir, "gen-trail-0001", { no: undefined, added: undefined });
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      "levels/trail/gen-trail-0001.json: [generated-id]",
    );
  });

  it("fails a file with the number of a generated level", () => {
    const dir = fixture();
    trail(dir, "t-new1", { no: 100 });
    trail(dir, "t-new2", { no: 101 });
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("levels/trail/t-new2.json: [no-range] no 101");
    expect(r.stderr).not.toContain("t-new1");
  });

  it("fails two levels of one type with the same board", () => {
    const dir = fixture();
    const { data } = JSON.parse(readFileSync(file(dir, "t-e01"), "utf8"));
    const { w, h, clues } = data;
    trail(dir, "t-new1", {
      no: undefined,
      added: undefined,
      data: { clues, h, w },
    });
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      "levels/trail/t-new1.json: [duplicate] the same board as levels/trail/t-e01.json",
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

  it("fails a super hard level of a type that has none", () => {
    const dir = fixture();
    const path = join(dir, "levels", "sudoku6", "s-h01.json");
    const raw = JSON.parse(readFileSync(path, "utf8"));
    raw.difficulty = "superhard";
    delete raw.timeLimit;
    writeFileSync(path, JSON.stringify(raw));
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      'levels/sudoku6/s-h01.json: [superhard] type "sudoku6" has no super hard levels',
    );
  });

  it("refuses a timeLimit on a super hard level", () => {
    const dir = fixture();
    const path = join(dir, "levels", "slide", "d-h01.json");
    const raw = JSON.parse(readFileSync(path, "utf8"));
    raw.difficulty = "superhard";
    raw.timeLimit = 600;
    writeFileSync(path, JSON.stringify(raw));
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      "levels/slide/d-h01.json: [time-limit] a super hard level never has a timeLimit",
    );

    delete raw.timeLimit;
    writeFileSync(path, JSON.stringify(raw));
    const without = check(dir);
    expect(without.status, without.stderr).toBe(0);
  });

  it("wants a timeLimit on exactly the timed difficulties of a type", () => {
    const dir = fixture();
    const set = (id: string, timeLimit: number | undefined) => {
      const path = join(dir, "levels", "flags", `${id}.json`);
      const raw = JSON.parse(readFileSync(path, "utf8"));
      writeFileSync(path, JSON.stringify({ ...raw, timeLimit }));
    };
    set("fg-m01", undefined);
    set("fg-e01", 60);
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("levels/flags/fg-m01.json: [time-limit]");
    expect(r.stderr).toContain("levels/flags/fg-e01.json: [time-limit]");
  });

  it("refuses a timeLimit that nobody can meet, and a level without one", () => {
    const dir = fixture();
    const set = (id: string, timeLimit: number | undefined) => {
      const path = join(dir, "levels", "recall", `${id}.json`);
      const raw = JSON.parse(readFileSync(path, "utf8"));
      writeFileSync(path, JSON.stringify({ ...raw, timeLimit }));
    };
    set("rc-e01", undefined);
    set("rc-m01", 40);
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("levels/recall/rc-e01.json: [time-limit]");
    expect(r.stderr).toContain(
      "levels/recall/rc-m01.json: [time-limit] a timeLimit of 40 seconds is too short: this level needs at least 41",
    );
  });
});

describe("unstamped levels", () => {
  const fresh = { no: undefined, added: undefined };

  it("passes a new level without no and added, with a notice", () => {
    const dir = fixture();
    trail(dir, "t-new1", fresh);
    const r = check(dir);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toContain("1 level(s) not numbered yet");
  });

  it("fails a level with only one of no and added", () => {
    const dir = fixture();
    trail(dir, "t-new1", { no: undefined });
    const r = check(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("levels/trail/t-new1.json: [stamp]");
  });

  it("passes a new level without a difficulty, until it has a no", () => {
    const dir = fixture();
    trail(dir, "t-new1", { ...fresh, difficulty: undefined, effort: 3 });
    const r = check(dir);
    expect(r.status, r.stderr).toBe(0);

    edit(dir, "t-new1", { no: 50, added: "2026-12-01" });
    expect(check(dir).stderr).toContain(
      "levels/trail/t-new1.json: [stamp] a level with a no needs a difficulty",
    );
  });

  it("levels:stamp numbers only the new ones, once", () => {
    const dir = fixture();
    // The only level of its type with an effort: in the middle, so medium.
    trail(dir, "t-new2", { ...fresh, difficulty: undefined, effort: 3 });
    trail(dir, "t-new1", fresh);
    const before = readFileSync(file(dir, "t-e01"), "utf8");
    const r = stampLevels(dir);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("2 level(s) stamped");

    const one = JSON.parse(readFileSync(file(dir, "t-new1"), "utf8"));
    const two = JSON.parse(readFileSync(file(dir, "t-new2"), "utf8"));
    expect([one.no, two.no]).toEqual([4, 5]);
    expect(one.added).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect([one.difficulty, two.difficulty]).toEqual(["easy", "medium"]);
    for (const level of [one, two]) {
      expect(Object.keys(level).slice(0, 4)).toEqual([
        "id",
        "type",
        "difficulty",
        "no",
      ]);
    }
    expect(readFileSync(file(dir, "t-e01"), "utf8")).toBe(before);
    expect(check(dir).status).toBe(0);
    expect(stampLevels(dir).stdout).toContain("0 level(s) stamped");
  });
});

describe("levels:check base", () => {
  it("fails a removed level", () => {
    const dir = fixture();
    commitBase(dir);
    expect(check(dir, { BASE_REF: "HEAD" }).status).toBe(0);

    rmSync(file(dir, "t-h01"));
    const r = check(dir, { BASE_REF: "HEAD" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('[base-removed] level "t-h01" was removed');
  });

  it("fails a published level whose number, date or difficulty changes", () => {
    const dir = fixture();
    commitBase(dir);
    edit(dir, "t-e01", { no: 9 });
    edit(dir, "t-m01", { added: "2020-01-01", difficulty: "hard" });
    edit(dir, "t-h01", { credit: { name: "Someone" } }); // allowed
    const r = check(dir, { BASE_REF: "HEAD" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("t-e01.json: [base-changed] no was 1, now 9");
    expect(r.stderr).toContain("t-m01.json: [base-changed] added was");
    expect(r.stderr).toContain(
      "t-m01.json: [base-changed] difficulty was medium, now hard",
    );
    expect(r.stderr).not.toContain("t-h01");
  });

  it("lets d-h01 alone become super hard", () => {
    const dir = fixture();
    const label = (id: string, difficulty: string, timeLimit?: number) => {
      const path = join(dir, "levels", "slide", `${id}.json`);
      const raw = JSON.parse(readFileSync(path, "utf8"));
      writeFileSync(path, JSON.stringify({ ...raw, difficulty, timeLimit }));
    };
    label("d-h01", "hard", 600);
    commitBase(dir);
    label("d-h01", "superhard");
    const r = check(dir, { BASE_REF: "HEAD" });
    expect(r.status, r.stderr).toBe(0);

    label("d-m01", "superhard");
    const other = check(dir, { BASE_REF: "HEAD" });
    expect(other.status).toBe(1);
    expect(other.stderr).toContain(
      "d-m01.json: [base-changed] difficulty was medium, now superhard",
    );
    expect(other.stderr).not.toContain("d-h01");

    label("d-h01", "medium");
    expect(check(dir, { BASE_REF: "HEAD" }).stderr).toContain(
      "d-h01.json: [base-changed] difficulty was hard, now medium",
    );
  });

  it("passes a new level, then its stamp", () => {
    const dir = fixture();
    trail(dir, "t-new1", { no: undefined, added: undefined });
    commitBase(dir);
    expect(stampLevels(dir).status).toBe(0);
    const r = check(dir, { BASE_REF: "HEAD" });
    expect(r.status, r.stderr).toBe(0);
  });

  it("fails a changed earlier door", () => {
    const dir = fixture();
    commitBase(dir);
    const path = join(dir, DOORS);
    const [one, two, ...rest] = JSON.parse(readFileSync(path, "utf8"));
    writeFileSync(path, JSON.stringify([two, one, ...rest]));
    const r = check(dir, { BASE_REF: "HEAD" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      `[door-changed] door 1 was "${one}", now "${two}"`,
    );
  });

  it("fails in CI without BASE_REF", () => {
    const dir = fixture();
    commitBase(dir);
    const r = check(dir, { CI: "1" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("BASE_REF: [base] is required when CI is set");
  });
});
