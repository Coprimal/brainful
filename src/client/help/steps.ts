import { createContext } from "preact";
import { useContext, useEffect } from "preact/hooks";

// A complex guide (the type sets `complexGuide: true`) has steps. HelpDialog
// owns the step and its Back/Next buttons; the guide reads the step here and
// tells the dialog how many steps it has.

export type GuideSteps = {
  step: number;
  /** Bumped by the dialog's Replay button: the demo restarts. */
  replay: number;
  setCount(count: number): void;
};

export const StepsContext = createContext<GuideSteps>({
  step: 0,
  replay: 0,
  setCount: () => {},
});

/** Call from a guide with its step count; returns the current step. */
export function useGuideSteps(count: number): number {
  const { step, setCount } = useContext(StepsContext);
  useEffect(() => setCount(count), [count, setCount]);
  return Math.min(step, count - 1);
}
