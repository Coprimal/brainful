// Types only: the worker's zod and core registry stay out of the page's chunk.
import type { Evaluation, Question } from "./evaluate.worker.ts";

// The page's side of the check: when it runs, and what ends it.

export type CheckResult =
  | Evaluation
  /**
   * No answer to be had: the worker did not load (offline, or a new version of
   * the site) or crashed. It says nothing about the level; `check` tries again.
   */
  | { status: "failed" };

export type Checker = {
  /** After every edit of the level: only the newest one gets a result. */
  check(question: Question): void;
  /**
   * Drops the check that is waiting or running, and the worker: the document
   * is no level now, or the page goes away. `check` may follow.
   */
  stop(): void;
};

const QUIET_MS = 400; // after the last edit
const ANSWER_MS = 10_000; // from the question to a worker that has loaded
const LOAD_MS = 30_000; // for the worker's download, once a question waits

const newWorker = () =>
  new Worker(new URL("./evaluate.worker.ts", import.meta.url), {
    type: "module",
  });

/** `onResult` gets one result per check, unless a newer one or `stop` came. */
export function openChecker(
  onResult: (result: CheckResult) => void,
  makeWorker: () => Worker = newWorker,
): Checker {
  let worker: Worker | undefined;
  let ready = false; // it has loaded
  let busy = false; // it is working on `question`
  let question: Question | undefined; // asked for, no result yet
  let timer: ReturnType<typeof setTimeout> | undefined;

  function drop() {
    worker?.terminate();
    worker = undefined;
    ready = busy = false;
  }
  function finish(result: CheckResult) {
    clearTimeout(timer);
    question = undefined;
    busy = false;
    onResult(result);
  }
  function limit(ms: number, status: "unknown" | "failed") {
    clearTimeout(timer);
    timer = setTimeout(() => {
      drop();
      finish({ status });
    }, ms);
  }

  function send() {
    busy = true;
    limit(ANSWER_MS, "unknown");
    worker?.postMessage(question);
  }
  function open() {
    const mine = makeWorker();
    worker = mine;
    // An event of a terminated worker may still be on its way.
    mine.onmessage = ({ data }: MessageEvent<"ready" | Evaluation>) => {
      if (worker !== mine) return;
      if (data !== "ready") return finish(data);
      ready = true;
      if (question) send();
    };
    mine.onerror = () => {
      if (worker !== mine) return;
      drop();
      // Without a question the next one just makes a new worker.
      if (question) finish({ status: "failed" });
    };
  }

  function stop() {
    clearTimeout(timer);
    question = undefined;
    // An idle worker is kept for the next check, and so is one that is still
    // loading: edits never start its download over.
    if (busy) drop();
  }

  return {
    check(next) {
      stop();
      timer = setTimeout(() => {
        question = next;
        if (ready) return send();
        limit(LOAD_MS, "failed");
        if (!worker) open();
      }, QUIET_MS);
    },
    stop() {
      stop();
      drop();
    },
  };
}
