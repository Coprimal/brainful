import { describe, expect, it } from "vitest";
import {
  hashOf,
  MAX_STEPS,
  NO_HISTORY,
  readStored,
  record,
  redo,
  undo,
} from "../../src/client/create/doc.ts";

describe("undo steps", () => {
  it("make one of a drag, until an undo ends it", () => {
    const drag = {};
    let h = record(NO_HISTORY, "a", drag); // a → b
    h = record(h, "b", drag); // b → c
    const back = undo(h, "c");
    expect(back?.level).toBe("a");
    if (!back) return;
    expect(undo(back.history, "a")).toBeNull();
    const again = redo(back.history, "a");
    expect(again?.level).toBe("c");
    if (!again) return;
    expect(redo(again.history, "c")).toBeNull();
    // The finger is still down: what it draws now is a step of its own.
    h = record(again.history, "c", drag);
    expect(undo(h, "d")?.level).toBe("c");
    // An edit after an undo drops what could be redone.
    expect(record(back.history, "a").future).toEqual([]);
  });

  it("keep the newest ones", () => {
    let h = NO_HISTORY;
    for (let i = 0; i <= MAX_STEPS; i++) h = record(h, i);
    expect(h.past).toHaveLength(MAX_STEPS);
    expect(undo(h, "now")?.level).toBe(MAX_STEPS);
  });
});

describe("a stored document", () => {
  const editor = {
    read: (raw: unknown) => (typeof raw === "string" ? raw : null),
    toData: (doc: unknown) => (doc ? { data: { doc } } : { problems: [] }),
  };
  const read = (raw: unknown) => readStored(raw, editor);

  it("keeps the solve only for the level it solves", () => {
    const solved = { hash: hashOf({ doc: "a" }), submission: 1 };
    expect(read({ level: "a", solved })).toEqual({ level: "a", solved });
    expect(read({ level: "b", solved })).toEqual({ level: "b" });
    expect(read({ level: "", solved })).toEqual({ level: "" });
  });

  it("is null when the type cannot read it", () => {
    expect([read(null), read("a"), read({}), read({ level: 1 })]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});
