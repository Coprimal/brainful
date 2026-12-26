import { useEffect, useRef, useState } from "preact/hooks";
import type { Outcome } from "../../core/iq.ts";
import { useWake } from "./clock";
import {
  type Asked,
  answerPuzzle,
  leftOf,
  pausePuzzle,
  type Reply,
  type Running,
  sentAnswer,
  startPuzzle,
} from "./state.ts";

// One running puzzle from its board to its outcome: what the server is asked,
// and when. The shell draws the phase it is in.

/** The server takes an answer this long after the limit, so ask it then. */
const GRACE_MS = 3000;
const ASK_AGAIN_MS = 1000;

export type Phase =
  | { is: "play" }
  /** A round that can be handed in only once; `asks`: "Hand in" is needed. */
  | { is: "round"; submission: unknown; right: boolean; asks: boolean }
  /** An answer or a skip is on its way; the clock stands. */
  | { is: "sending" }
  /** `up`: no time left; else its board is missing. The server is asked. */
  | { is: "waiting"; up: boolean }
  | { is: "stuck"; signedOut: boolean; again(): void }
  /** `says`: the message; `over`: that was the last puzzle. */
  | { is: "closed"; outcome: Outcome; says: string; over: boolean };

/** The board on the screen; every new `key` is a fresh one. */
export type Board = Pick<Running, "prompt" | "data"> & { key: number };

/** While the clock runs. */
const isOpen = ({ is }: Phase) => is === "play" || is === "round";

export function usePuzzle(
  { id, n, running: first }: Asked & { running: Running },
  wasRenewed: boolean,
  /** The state has moved on from this puzzle. */
  isPast: boolean,
  /** The guide is open: the clock stands, as long as the server lets it. */
  reading: boolean,
  onGone: () => void,
) {
  const asked = { id, n };
  /** Left while its answer was on the way, which still goes on. */
  const [sent] = useState(() => sentAnswer(asked));
  const [phase, setPhase] = useState<Phase>(() => {
    if (sent) return { is: "sending" };
    if (first.data === null) return { is: "waiting", up: false };
    return leftOf(first) > 0 ? { is: "play" } : { is: "waiting", up: true };
  });
  /** The same, for a reply that finds the puzzle further than it was. */
  const now = useRef(phase);
  const [board, setBoard] = useState<Board>({ ...first, key: 0 });
  const [clock, setClock] = useState({ running: first, key: 0 });
  const [renewed, setRenewed] = useState(wasRenewed);
  /** Waiting, and the server did not answer. */
  const [lost, setLost] = useState(false);
  /** The board of the next reply is taken too, not only its time. */
  const wanted = useRef<"missing" | "renewed" | null>(
    first.data === null ? "missing" : null,
  );
  /** The open phase that waiting broke off: a round stays handed in. */
  const held = useRef<Phase>({ is: "play" });
  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  const go = (next: Phase) => {
    now.current = next;
    setPhase(next);
    setLost(false);
  };
  const wait = (up: boolean) => {
    const at = now.current;
    if (isOpen(at)) held.current = at;
    if (at.is !== "waiting" || at.up !== up) go({ is: "waiting", up });
  };
  /** What a puzzle that closed by itself says, when it was not solved. */
  const missed = () =>
    leftOf(clock.running) > 0 ? "iq.outcome.0" : "level.timeUp";

  const resume = (running: Running) => {
    if (running.data === null) return wait(false);
    if (running.leftMs <= 0) return wait(true);
    if (wanted.current) {
      const { prompt, data } = running;
      setBoard((b) => ({ prompt, data, key: b.key + 1 }));
      if (wanted.current === "renewed") setRenewed(true);
      wanted.current = null;
      held.current = { is: "play" };
    }
    setClock((c) => ({ running, key: c.key + 1 }));
    if (!isOpen(now.current)) go(held.current);
  };
  /** `says`: for outcome 0. `again`: what "Try again" does. */
  const take = (reply: Reply, says: string, again: () => void) => {
    if (reply.kind === "running") return resume(reply.running);
    if (reply.kind === "wrong") return void renew();
    if (reply.kind === "gone") return onGone();
    if (reply.kind === "closed") {
      const outcome = reply.outcome ?? 0;
      return go({
        is: "closed",
        outcome,
        says: outcome > 0 ? `iq.outcome.${outcome}` : says,
        over: reply.result !== null,
      });
    }
    go({ is: "stuck", signedOut: reply.kind === "signed-out", again });
  };

  /** Right here but not there: the board has changed on the server. */
  const renew = async () => {
    wanted.current = "renewed";
    go({ is: "sending" });
    const reply = await startPuzzle(asked);
    if (live.current) take(reply, missed(), renew);
  };

  /** Null: a skip. `right`: it is a solution here. */
  const send = (submission: unknown, right: boolean) => {
    go({ is: "sending" });
    return sending(submission, right, answerPuzzle(asked, submission, right));
  };
  const sending = async (
    submission: unknown,
    right: boolean,
    request: Promise<Reply>,
  ) => {
    const again = () => void send(submission, right);
    const reply = await request;
    if (!live.current) return;
    // Still running there: it was not taken in.
    if (reply.kind === "running")
      return go({ is: "stuck", signedOut: false, again });
    const skipped = submission === null ? "iq.skipped" : "iq.outcome.0";
    take(reply, right ? "iq.late" : skipped, again);
  };
  useEffect(() => {
    if (sent) void sending(sent.submission, sent.solved, sent.reply);
  }, []);

  useEffect(() => {
    if (phase.is !== "waiting") return;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      const reply = await startPuzzle(asked);
      if (!live.current || now.current !== phase) return;
      setLost(reply.kind === "failed");
      if (reply.kind !== "failed")
        take(reply, phase.up ? "level.timeUp" : missed(), () => wait(phase.up));
      if (now.current === phase) timer = setTimeout(ask, ASK_AGAIN_MS);
    };
    timer = setTimeout(ask, phase.up ? GRACE_MS : ASK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  /** The clock has stood as long as it may: for this puzzle it runs on. */
  const [spent, setSpent] = useState(false);
  const standing = reading && !spent && isOpen(phase);
  const stands = useRef(false);
  stands.current = standing;
  const check = async () => {
    // Asking would let the clock go on: closing the guide asks.
    if (!isOpen(now.current) || stands.current) return;
    setClock((c) => ({ ...c, key: c.key + 1 }));
    const reply = await startPuzzle(asked);
    const at = now.current;
    if (!live.current || reply.kind === "failed") return;
    if (isOpen(at) || at.is === "waiting")
      take(reply, missed(), () => wait(false));
  };
  // The clock may have stood still meanwhile: at once by this computer's time,
  // then by the server's.
  useWake(check);
  /** One after the other: a pause must not come after what ends it. */
  const asking = useRef(Promise.resolve());
  useEffect(() => {
    if (!standing) return;
    const from = Date.now();
    let over = false;
    let timer: ReturnType<typeof setTimeout>;
    asking.current = asking.current.then(async () => {
      const left = await pausePuzzle(asked);
      if (left !== null && !over)
        timer = setTimeout(() => setSpent(true), left);
    });
    return () => {
      over = true;
      clearTimeout(timer);
      setClock(({ running, key }) => {
        const stood = Date.now() - Math.max(from, running.at);
        return {
          running: { ...running, at: running.at + stood },
          key: key + 1,
        };
      });
      asking.current = asking.current.then(check);
    };
  }, [standing]);
  // Not by a reply this shell waits for: closed in another tab, say.
  useEffect(() => {
    if (isPast) void check();
  }, [isPast]);

  return {
    phase,
    /** The phase of this moment, also between two renders. */
    now,
    go,
    send,
    /** The solution that was on its way when the shell opened. */
    solvedBefore: sent?.solved ? sent.submission : undefined,
    board,
    clock,
    standing,
    /** The time is up here: nothing is sent any more. */
    timeUp: () => isOpen(now.current) && wait(true),
    renewed,
    lost,
  };
}
