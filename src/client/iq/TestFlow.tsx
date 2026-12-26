import { useEffect, useRef, useState } from "preact/hooks";
import { useNews } from "./news.ts";
import { ReadyCard } from "./ReadyCard";
import { dropNews, type IqState, type Result } from "./state.ts";
import { type Playing, TestShell } from "./TestShell";

type Props = {
  /** As `useIq` has it. */
  state: Extract<IqState, { kind: "ready" }>;
  /**
   * There is no test to go on with, and the player has seen the last outcome.
   * `result` is this test's; null when there was no open test to begin with.
   */
  onOver(result: Result | null): void;
  /** The test is not this player's: to /iq. */
  onGone(): void;
};

/**
 * The running test: a ready card, its puzzle, the next ready card. The state is
 * at the next puzzle as soon as a reply comes, and without a test after the
 * last one, so the puzzle on the screen is kept here until Next. Whoever
 * mounts this therefore leaves it there until `onOver` or `onGone`.
 */
export function TestFlow({ state, onOver, onGone }: Props) {
  const newsOf = useNews();
  const { test, last, resent, resending } = state;
  const shown = useRef<Playing | null>(null);
  const [passed, setPassed] = useState(0);
  if (!shown.current && test?.running) shown.current = test;
  const hadTest = useRef(false);
  if (test) hadTest.current = true;
  const over = !shown.current && !test;
  useEffect(() => {
    if (over) onOver(hadTest.current ? last : null);
  }, [over]);

  const puzzle = shown.current;
  if (puzzle) {
    return (
      <TestShell
        key={`${puzzle.id} ${puzzle.n}`}
        puzzle={puzzle}
        wasRenewed={resent?.n === puzzle.n && resent.outcome === null}
        resending={resending}
        isPast={test?.id !== puzzle.id || test.n !== puzzle.n}
        onNext={() => {
          dropNews();
          shown.current = null;
          setPassed(passed + 1);
        }}
        onGone={onGone}
      />
    );
  }
  if (!test || test.running) return null;
  return (
    <ReadyCard
      key={`${test.id} ${test.n}`}
      test={test}
      news={newsOf(resent, test.done)}
      focus={passed > 0}
      onGone={onGone}
    />
  );
}
