import { z } from "zod";
import { doorId, doorNo, doorsOpened, GUEST_DOORS } from "../../core/doors.ts";
import { Level } from "../../core/level.ts";
import { api, isStatus } from "../api.ts";
import { account, game } from "../store/game.ts";

// A door as the server gives it: a board without its level's id, number or
// difficulty.

const Answer = z.object({
  /** How many doors there are. */
  total: z.number(),
  level: Level.pick({ type: true, data: true, prompt: true, timeLimit: true }),
});

export type OpenDoor = {
  no: number;
  total: number;
  /** For the run and the shell. "easy" stands in for the unknown difficulty. */
  level: Level;
  /** For the type's View: "hard", so no board tells more than it should. */
  viewLevel: Level;
};

export type DoorResult =
  | ({ kind: "open" } & OpenDoor)
  /** An earlier door comes first. */
  | { kind: "locked" }
  /** A guest past the doors of guests. */
  | { kind: "no-session" }
  | { kind: "not-found" }
  | { kind: "failed" };

/** The solves of doors on their way: each opens the next door. */
let saving: Promise<unknown> = Promise.resolve();

/** `loadDoor` waits for this solve. */
export function savingDoor<T>(solve: Promise<T>): Promise<T> {
  saving = Promise.allSettled([saving, solve]);
  return solve;
}

/** The door at `/doors/<n>`; `n` is any text. */
export async function loadDoor(n: string): Promise<DoorResult> {
  const no = doorNo(`door-${n}`);
  if (no === null) return { kind: "not-found" };
  await saving;
  // Only this browser knows a guest's doors.
  if (!account.me()) {
    if (no > GUEST_DOORS) return { kind: "no-session" };
    if (no > doorsOpened(game.state().solves) + 1) return { kind: "locked" };
  }
  try {
    const answer = Answer.parse(await api("GET", `/api/doors/${no}`));
    const level = { ...answer.level, id: doorId(no) };
    return {
      kind: "open",
      no,
      total: answer.total,
      // No type reads the number, day and credit that a door does not have.
      level: { ...level, difficulty: "easy" } as Level,
      viewLevel: { ...level, difficulty: "hard" } as Level,
    };
  } catch (e) {
    if (isStatus(e, 403)) return { kind: "locked" };
    if (isStatus(e, 404)) return { kind: "not-found" };
    if (!isStatus(e, 401)) return { kind: "failed" };
    // Only the account's own requests drop its copy in this browser.
    if (account.me()) await account.sync().catch(() => {});
    return { kind: "no-session" };
  }
}
