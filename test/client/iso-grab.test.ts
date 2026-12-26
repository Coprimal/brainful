import { describe, expect, it } from "vitest";
import {
  attachIsoPointer,
  type Held,
  type IsoPointerOptions,
} from "../../src/client/board/isoInput.ts";

// A press that a type takes for itself (`grab`), beside those that turn the
// board.

function board(grab?: IsoPointerOptions["grab"], enabled = true) {
  const el = Object.assign(new EventTarget(), {
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    setAttribute: () => {},
    removeAttribute: () => {},
  });
  const seen: string[] = [];
  const detach = attachIsoPointer(el as unknown as HTMLElement, () => ({
    enabled,
    pick: () => "it",
    grab,
    onTap: (id) => seen.push(`tap ${id}`),
    onDrag: (dx, dy) => seen.push(`drag ${dx} ${dy}`),
    onDrop: () => seen.push("drop"),
  }));
  const send = (type: string, x: number, y: number, pointerType = "mouse") =>
    el.dispatchEvent(
      Object.assign(new Event(`pointer${type}`), {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        clientX: x,
        clientY: y,
        pointerType,
      }),
    );
  return { seen, send, detach };
}

const holding = (log: string[]) => (): Held => ({
  onMove: (dx, dy) => log.push(`move ${dx} ${dy}`),
  onDrop: () => log.push("let go"),
  onCancel: () => log.push("cancel"),
  onTap: () => log.push("own tap"),
});

describe("a press the type takes", () => {
  it("gets its moves and its end, and the board stays", () => {
    const log: string[] = [];
    const { seen, send } = board(holding(log));
    send("down", 10, 10);
    send("move", 12, 10);
    send("move", 30, 15);
    send("up", 30, 15);
    expect(log).toEqual(["move 20 5", "let go"]);
    expect(seen).toEqual([]);
  });

  it("is a tap without a move, and a drag that ended fast is none", () => {
    const log: string[] = [];
    const { send } = board(holding(log));
    send("down", 10, 10);
    send("up", 11, 10);
    send("down", 10, 10);
    send("up", 60, 10);
    expect(log).toEqual(["own tap", "move 50 0", "let go"]);
  });

  it("is told when it is cut short", () => {
    const log: string[] = [];
    const { seen, send } = board(holding(log));
    send("down", 10, 10);
    send("move", 40, 10);
    send("cancel", 40, 10);
    send("move", 80, 10);
    expect(log).toEqual(["move 30 0", "cancel"]);
    expect(seen).toEqual([]);
  });

  it("is not asked for when the board is not in play", () => {
    const log: string[] = [];
    const { send } = board(holding(log), false);
    send("down", 10, 10);
    send("up", 10, 10);
    expect(log).toEqual([]);
  });
});

describe("a press nobody takes", () => {
  const drag = (grab: IsoPointerOptions["grab"], kind: string) => {
    const { seen, send } = board(grab);
    send("down", 10, 10, kind);
    send("move", 40, 30, kind);
    send("move", 50, 40, kind);
    send("up", 50, 40, kind);
    return seen;
  };

  it("turns the board; a finger tilts it only where nothing scrolls", () => {
    const free = drag(undefined, "mouse");
    expect(free.at(-1)).toBe("drop");
    expect(free.slice(0, -1).some((s) => !s.endsWith(" 0"))).toBe(true);
    expect(drag(() => null, "mouse")).toEqual(free);
    expect(drag(() => null, "touch")).toEqual(free);
    const flat = drag(undefined, "touch");
    expect(flat.length).toBeGreaterThan(1);
    expect(flat.slice(0, -1).every((s) => s.endsWith(" 0"))).toBe(true);
  });

  it("still taps", () => {
    const { seen, send } = board(() => null);
    send("down", 10, 10);
    send("up", 10, 10);
    expect(seen).toEqual(["tap it"]);
  });
});
