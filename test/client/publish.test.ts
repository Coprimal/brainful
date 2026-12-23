import { expect, it, vi } from "vitest";

// The texts read the page's language as soon as they load; Node has no page.
vi.hoisted(() => vi.stubGlobal("document", { documentElement: {} }));

import { HttpError } from "../../src/client/api.ts";
import { readEntries } from "../../src/client/create/entries.ts";
import {
  addedPath,
  failureOf,
  missingFor,
  readAdded,
  readDevAnswer,
  refusalOf,
  unsaved,
} from "../../src/client/create/publish.ts";
import { translate } from "../../src/client/i18n.ts";
import "../../src/client/create/strings.ts";
import { SITES } from "../../src/client/level/Share.tsx";

const texts = (keys: string[]) => {
  for (const key of keys) expect(translate(key), key).not.toBe(key);
};

it("names the first thing a level needs before it can be published", () => {
  const rating = {
    difficulty: "easy",
    score: 0,
    reason: { en: "", vi: "" },
  } as const;
  const ready = {
    found: { data: 1 },
    result: { status: "fine", rating },
    solved: true,
    titleError: false,
  } as const;
  const keys = [
    missingFor({ ...ready, found: { problems: [] } }),
    missingFor({ ...ready, result: null }),
    missingFor({ ...ready, result: { status: "several", second: null } }),
    missingFor({ ...ready, solved: false }),
    missingFor({ ...ready, titleError: true }),
  ];
  expect(new Set(keys).size).toBe(5);
  texts(keys.map(String));
  expect(missingFor(ready)).toBeNull();
});

it("has its own sentence for every answer of the server", () => {
  expect(refusalOf({ ok: true })).toBeNull();
  const reasons = [
    "wrong",
    "stale",
    "daily-limit",
    "published-before",
    "removed-before",
  ].map((reason) => refusalOf({ ok: false, reason }));
  const errors = [400, 401, 404, 409, 429].map((status) =>
    failureOf(new HttpError(status)),
  );
  const all = [...reasons, ...errors, failureOf(new TypeError("offline"))];
  const keys = all.map((refusal) => String(refusal?.text));
  expect(new Set(keys).size).toBe(all.length);
  texts(keys);
  expect(refusalOf({ ok: false, reason: "constructor" })).toEqual({
    text: "common.failed",
  });
  expect(refusalOf(null)).toEqual({ text: "common.failed" });
});

it("says why the last edits could not be saved", () => {
  expect(unsaved("signed-out", "admin").text).toBe("save.adminEnded");
  const why = ["signed-out", "offline", "conflict", "elsewhere"] as const;
  texts(
    [...why, "gone" as const, "refused" as const].map(
      (w) => unsaved(w, "p").text,
    ),
  );
});

it("reads an added level strictly, from the address too", () => {
  const added = { id: "some-abc123", no: 4 };
  const { searchParams } = new URL(addedPath(added), "http://localhost");
  const read = (q: URLSearchParams) => readAdded(q.get("added"), q.get("no"));
  expect(read(searchParams)).toEqual(added);
  expect(readAdded("../admin", "4")).toBeNull();
  expect(readAdded("some-abc123", "4x")).toBeNull();
  expect(readAdded("some-abc123", "0")).toBeNull();
  expect(readAdded(undefined, undefined)).toBeNull();
});

it("reads what the dev server says", () => {
  const level = { id: "some-abc123", no: 4 };
  expect(readDevAnswer({ ok: true, ...level })).toEqual(level);
  expect(
    readDevAnswer({ ok: false, reason: "duplicate", ...level }),
  ).toMatchObject({ same: level });
  expect(
    readDevAnswer({ ok: false, reason: "invalid", message: "why" }),
  ).toMatchObject({ detail: "why" });
  expect(readDevAnswer(null)).toEqual({ text: "common.failed" });
});

it("reads the counts and the reason of a removed level", () => {
  const raw = {
    id: "made-abcdefghij12",
    type: "some",
    title: "",
    status: "removed",
    difficulty: null,
    updatedAt: 1,
    publishedAt: 2,
    plays: 3,
    solves: 2,
    removedReason: "copied",
  };
  const entry = { at: 2, plays: 3, solves: 2, removedReason: "copied" };
  const [read, odd] = readEntries({
    entries: [null, raw, { ...raw, plays: "3", removedReason: "odd" }],
  });
  expect(read).toMatchObject(entry);
  expect(odd).toMatchObject({ plays: 0, removedReason: null });
  expect(readEntries([raw])).toEqual([]);
});

it("shares only the text and the link", () => {
  const data = { text: "A & B + C?", url: "https://x.test/play/a" };
  const params = Object.fromEntries(
    SITES.map(({ name, href }) => [
      name,
      Object.fromEntries(new URL(href(data)).searchParams),
    ]),
  );
  expect(params).toEqual({
    WhatsApp: { text: `${data.text}\n${data.url}` },
    Telegram: data,
    X: data,
    Facebook: { u: data.url },
    LinkedIn: { url: data.url },
  });
});
