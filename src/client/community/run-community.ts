import type { LevelFile } from "../../core/level.ts";
import { type Api, api, HttpError, isStatus, retry, sleep } from "../api.ts";
import { markPlayed } from "../help/seen.ts";
import { translate } from "../i18n";
import type { Run, RunCard, RunState } from "../level/run.ts";
import type { CommunityLevel } from "./data.ts";
import { playerHref } from "./listing.ts";
import "./strings.ts";

const CARD: RunCard = {
  stars: false,
  hints: false,
  note: "made.noStars",
  action: { label: "made.own", href: "/create" },
};
const GUEST_CARD: RunCard = { ...CARD, note: "made.guest" };

const SOLVED = { ok: true, earned: null } as const;

/** Why a solve was not saved: a key of the `unsaved.` messages. */
function reasonOf(e: unknown) {
  if (isStatus(e, 401)) return "signed-out";
  if (isStatus(e, 404)) return "gone";
  return e instanceof HttpError ? "unknown-play" : "network";
}

/**
 * A player's level. The server keeps the first solve of a signed-in player and
 * a guest's stays nowhere. It never touches the player's game, so it can give
 * no stars: from the store it takes only types.
 */
export function communityRun(
  level: LevelFile,
  {
    title,
    author,
    authorId,
    past,
    signedIn,
    feedback,
    call = api,
    wait = sleep,
  }: Pick<CommunityLevel, "title" | "author" | "authorId" | "past"> & {
    signedIn(): boolean;
    feedback?: Run["feedback"];
    call?: Api;
    wait?(ms: number): Promise<void>;
  },
): Run {
  let state: RunState = {
    hearted: false,
    hintsTaken: 0,
    balance: 0,
    solvedBefore: past !== null,
  };
  const listeners = new Set<() => void>();
  /** The start of each play on its way to the server; none for a guest's. */
  const starts = new Map<string, Promise<unknown> | undefined>();
  const path = `/api/community/${level.id}`;

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    state: () => state,
    // Read at each render: the language and the session can change meanwhile.
    get label() {
      return title || translate("made.untitled");
    },
    get by() {
      return {
        before: translate("made.byLink"),
        // Both are empty once the author's account is deleted.
        name: author || translate("made.deleted"),
        href: authorId ? playerHref(authorId) : undefined,
      };
    },
    get card() {
      return signedIn() ? CARD : GUEST_CARD;
    },
    difficulty: level.difficulty,
    back: `/type/${level.type}?tab=community`,
    badges: false,
    past: () => past ?? undefined,

    async start() {
      const n = starts.size + 1;
      const id = `play-${n}`;
      const sent = signedIn()
        ? retry(() => call("POST", `${path}/start`), {
            tries: 4,
            wait,
            // A late try would restart the clock of the play started since.
            live: () => starts.size === n,
          }).catch(() => {}) // the solve is kept without it, only not its time
        : undefined;
      starts.set(id, sent);
      return id;
    },

    async solve(playId, submission, _ms, guideMs) {
      state = { ...state, solvedBefore: true };
      for (const listener of [...listeners]) listener();
      const started = starts.get(playId);
      // Signed out since the start: sent all the same, the answer says so.
      if (!started && !signedIn()) return SOLVED;
      await started;
      try {
        // Sent twice does no harm: the server keeps the first one.
        const result = await retry(
          () =>
            call("POST", `${path}/solve`, {
              submission,
              ...(guideMs ? { guideMs } : {}),
            }),
          { tries: 3, wait },
        );
        const { ok } = Object(result) as { ok?: unknown };
        return ok === true ? SOLVED : { ok: false, reason: "unknown-play" };
      } catch (e) {
        return { ok: false, reason: reasonOf(e) };
      }
    },

    async fail() {}, // not counted
    markPlayed: () => markPlayed(level.type),
    hint: "free",
    async share() {}, // counts toward no badge
    feedback,
  };
}
