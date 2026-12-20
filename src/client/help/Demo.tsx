import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Locale } from "../i18n";
import { type DemoBeat, type HandTarget, runScript } from "./script";
import "./help.css";

export type { DemoBeat, HandTarget } from "./script";

// The guides' shared frame: a looping demo on the type's own small board. A
// script of beats says what the board shows, where a hand goes and a caption of
// a few words; the guide draws the board from the beat's index and the loop
// counter. Under reduced motion the demo is the last beat as a still picture,
// the hand resting on its target, with no loop and no timers. The caption
// explains it to screen readers, so the stage is hidden from assistive tech.

export type DemoContext = {
  /** Changes on every (re)start and loop: a key for the board's own reset. */
  play: string;
  /** The loop counter (0 on the first pass). */
  loop: number;
  /** Reduced motion: this is the final still. */
  still: boolean;
};

const REPLAY = { en: "Replay", vi: "Xem lại" } as const;
const DRAG_HOLD = 380;

/** True when the player asked the system for less motion. */
export function prefersStill(): boolean {
  return (
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

type At = { replay: number; loop: number; beat: number };
type Hand = {
  x: number;
  y: number;
  /** Shown, placed (first placement has no glide), pressed (a drag holds). */
  shown: boolean;
  placed: boolean;
  held: boolean;
};

/** The centre of a target in stage pixels; null when it is not on the stage. */
function measure(stage: HTMLElement, t: HandTarget): [number, number] | null {
  const box = stage.getBoundingClientRect();
  if (typeof t !== "string") return [t.x * box.width, t.y * box.height];
  // A malformed selector in a script is a typo, never a reason to break the
  // dialog: the hand just stays where it was.
  let el: Element | null = null;
  try {
    el = stage.querySelector(t);
  } catch {
    return null;
  }
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
}

/** A tiny pictogram for what the beat asks the player to do. */
function Pictogram({ action }: { action: "tap" | "drag" | undefined }) {
  return (
    <svg class="demo-picto" viewBox="0 0 24 24" aria-hidden="true">
      {action === "drag" ? (
        <path d="M4 17c4-1 6-9 10-9h3M14 5l3 3-3 3" />
      ) : (
        <>
          <circle cx="12" cy="12" r="3" />
          <circle cx="12" cy="12" r="8" />
        </>
      )}
    </svg>
  );
}

export function Demo({
  locale,
  rules,
  script,
  children,
}: {
  locale: Locale;
  /** One short line: the controls and the goal. Optional. */
  rules?: Record<Locale, string>;
  script: DemoBeat[];
  /** The board for a beat (its index) and the loop's context. */
  children: (beat: number, ctx: DemoContext) => ComponentChildren;
}) {
  const [calm] = useState(prefersStill);
  const [replays, setReplays] = useState(0);
  const [at, setAt] = useState<At>(() => ({
    replay: 0,
    loop: 0,
    beat: calm ? script.length - 1 : 0,
  }));
  const [hand, setHand] = useState<Hand>({
    x: 0,
    y: 0,
    shown: false,
    placed: false,
    held: false,
  });
  const [size, setSize] = useState(0);
  const stage = useRef<HTMLDivElement>(null);

  // One timer chain per play; a replay or leaving clears it.
  useEffect(
    () =>
      runScript(
        script,
        { still: calm, hidden: () => document.hidden },
        (beat, loop) => setAt({ replay: replays, loop, beat }),
      ),
    [replays],
  );

  // A resized stage moves the targets: measure again (one read per change).
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setSize(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Where the hand goes: after the board has drawn this beat.
  useEffect(() => {
    const el = stage.current;
    const h = script[at.beat]?.hand;
    if (!el || !h) return setHand((s) => ({ ...s, shown: false }));
    const go = (t: HandTarget, held: boolean) => {
      const p = measure(el, t);
      if (p) {
        setHand((s) => ({
          x: p[0],
          y: p[1],
          shown: true,
          placed: s.shown || s.placed,
          held,
        }));
      }
    };
    if (h.action !== "drag" || calm) {
      go(h.to, false);
      return;
    }
    if (h.from) go(h.from, true);
    else setHand((s) => ({ ...s, held: true }));
    const timer = setTimeout(() => go(h.to, true), DRAG_HOLD);
    return () => clearTimeout(timer);
  }, [at.beat, at.loop, at.replay, size]);

  const beat = script[at.beat];
  const action = beat.hand?.action;
  const play = `${at.replay}:${at.loop}`;
  return (
    <div class={`demo${calm ? " is-still" : ""}`}>
      <p class="demo-caption" aria-live="polite">
        <Pictogram action={action} />
        <span>{beat.caption[locale]}</span>
      </p>
      <div
        class="demo-stage"
        ref={stage}
        aria-hidden="true"
        data-beat={at.beat}
      >
        {children(at.beat, { play, loop: at.loop, still: calm })}
        <div class="demo-layer">
          <span
            class={`demo-hand${hand.shown ? " is-shown" : ""}${hand.placed ? " is-placed" : ""}${hand.held ? " is-held" : ""}`}
            style={{ transform: `translate(${hand.x}px, ${hand.y}px)` }}
          >
            <span
              key={`${play}:${at.beat}`}
              class={`demo-glove${action === "tap" ? " is-tap" : ""}`}
            >
              <svg viewBox="0 0 40 48" aria-hidden="true">
                <g class="demo-lip" transform="translate(0 3)">
                  <HandShape />
                </g>
                <g class="demo-body">
                  <HandShape />
                </g>
                <path class="demo-shine" d="M17 8v10" />
              </svg>
            </span>
          </span>
          {action === "tap" && !calm && (
            <span
              key={`${play}:${at.beat}:ring`}
              class="demo-ring"
              style={{ left: `${hand.x}px`, top: `${hand.y}px` }}
            />
          )}
        </div>
      </div>
      {rules && <p class="demo-rules">{rules[locale]}</p>}
      {!calm && (
        <button
          type="button"
          class="demo-replay"
          aria-label={REPLAY[locale]}
          onClick={() => setReplays((n) => n + 1)}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4.5 10a5.5 5.5 0 1 0 1.8-4.1M4 3.5v3.5h3.5" />
          </svg>
        </button>
      )}
    </div>
  );
}

// A glove pointing up: a finger, a palm and a thumb, the fingertip at the top.
function HandShape() {
  return (
    <>
      <rect x="14" y="1" width="9" height="26" rx="4.5" />
      <rect x="7" y="20" width="27" height="25" rx="10" />
      <rect x="3" y="24" width="12" height="11" rx="5.5" />
    </>
  );
}
