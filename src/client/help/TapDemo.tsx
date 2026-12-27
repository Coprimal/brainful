import type { ComponentChildren } from "preact";
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";
import type { Locale } from "../i18n";
import { Icon } from "../ui/Icon";
import { fitStage } from "./fitStage";
import { type DemoText, prefersStill } from "./script";
import { StepsContext } from "./steps";
import { Glove } from "./TraceDemo";
import { type Band, handAt, type Pt, runTap, type TapFrame } from "./tap";
import "./help.css";

// A tap demo for pick-and-place boards: the hand glides from target to target,
// presses, and a ring spreads from each tap, all driven by one
// requestAnimationFrame clock (tap.ts). The scene marks its parts with data
// attributes, and the frames toggle classes on them, never through a render:
//   data-tap="id"    a target (its centre), tapped in the order of `taps`;
//   data-after="i"   on (.is-on) once tap i has landed, until the fade;
//   data-during="i"  on from tap i until the next tap lands (a selection);
//   data-band="i"    band i of `bands`: .is-on while lit (fades in and out),
//                    .is-done from its "done" flash until the loop restarts;
//   data-check-at    the check pops in over this element (else the stage).
// Solved: the green check pops in, the loop fades and restarts. Reduced
// motion: every tap landed, the hand on the last target, the check, no bands,
// no frames.

const NO_BANDS: readonly Band[] = [];

export function TapDemo({
  locale,
  text,
  taps,
  bands = NO_BANDS,
  children,
}: {
  locale: Locale;
  text: DemoText;
  /** The `data-tap` ids of the targets, in tap order. */
  taps: readonly string[];
  /** Runs of taps that light a part of the scene (`data-band`), then flash
   * done; each gets a pause after its last tap. A stable reference. */
  bands?: readonly Band[];
  /** The scene: a board and its pad, with the data attributes above. */
  children: ComponentChildren;
}) {
  const [calm] = useState(prefersStill);
  const { replay } = useContext(StepsContext);
  const stage = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLSpanElement>(null);
  const glove = useRef<HTMLSpanElement>(null);
  const ripple = useRef<HTMLSpanElement>(null);
  const check = useRef<HTMLSpanElement>(null);

  // Before it is painted, and before the places of the hand are measured
  useLayoutEffect(() => fitStage(stage.current), []);

  useEffect(() => {
    const st = stage.current;
    const h = hand.current;
    const gl = glove.current;
    const rp = ripple.current;
    const ok = check.current;
    if (!st || !h || !gl || !rp || !ok) return;
    const all = (attr: string) =>
      [...st.querySelectorAll<Element>(`[${attr}]`)].map(
        (el) => [el, Number(el.getAttribute(attr))] as const,
      );
    const after = all("data-after");
    const during = all("data-during");
    const lit = all("data-band");
    const targets = taps.map((id) =>
      st.querySelector<Element>(`[data-tap="${id}"]`),
    );

    // Target centres in stage pixels, as fractions of the stage's box, so a
    // transform on the dialog (its opening scale) does not skew them.
    let pts: Pt[] = [];
    let start: Pt = [0, 0];
    const measure = () => {
      const box = st.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return;
      const sx = st.clientWidth / box.width;
      const sy = st.clientHeight / box.height;
      pts = targets.map((el): Pt => {
        const r = el?.getBoundingClientRect();
        if (!r) return [0, 0];
        return [
          (r.left + r.width / 2 - box.left) * sx,
          (r.top + r.height / 2 - box.top) * sy,
        ];
      });
      // The hand comes in from the lower right of the stage.
      start = [st.clientWidth * 0.82, st.clientHeight * 0.96];
      const anchor = st
        .querySelector("[data-check-at]")
        ?.getBoundingClientRect();
      if (anchor) {
        ok.style.inset = "auto";
        ok.style.left = `${(anchor.left - box.left) * sx}px`;
        ok.style.top = `${(anchor.top - box.top) * sy}px`;
        ok.style.width = `${anchor.width * sx}px`;
        ok.style.height = `${anchor.height * sy}px`;
      }
    };

    let last: TapFrame | null = null;
    const place = () => {
      const f = last;
      if (!f) return;
      const [x, y] = handAt(start, pts, f);
      h.style.transform = `translate(${x}px, ${y}px)`;
      gl.style.transform = `scale(${1 - 0.1 * f.press})`;
      const at = pts[f.taps - 1];
      if (f.ripple >= 0 && at) {
        rp.style.transform = `translate(${at[0]}px, ${at[1]}px) scale(${0.9 + 0.8 * f.ripple})`;
        rp.style.opacity = String(0.5 * (1 - f.ripple));
      } else rp.style.opacity = "0";
    };

    measure();
    const ro =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            measure();
            place();
          });
    ro?.observe(st);

    const stop = runTap(
      taps.length,
      {
        still: calm,
        raf: (cb) => requestAnimationFrame(cb),
        caf: (id) => cancelAnimationFrame(id),
      },
      (f) => {
        last = f;
        place();
        h.style.opacity = String(f.opacity);
        const fading = f.phase === "fade";
        for (const [el, i] of after)
          el.classList.toggle("is-on", f.taps > i && !fading);
        for (const [el, i] of during)
          el.classList.toggle("is-on", f.taps === i + 1 && !fading);
        for (const [el, i] of lit) {
          const b = f.bands[i];
          el.classList.toggle("is-on", b === "on" || b === "done");
          el.classList.toggle("is-done", b === "done" || b === "after");
        }
        targets.forEach((el, i) => {
          el?.classList.toggle(
            "is-pressed",
            f.phase === "press" && f.to === i && f.press > 0.3,
          );
        });
        const done = f.phase === "hold" || fading;
        ok.style.opacity = done ? String(f.opacity) : "0";
        ok.classList.toggle("is-on", done);
      },
      bands,
    );
    return () => {
      stop();
      ro?.disconnect();
    };
  }, [replay, taps, bands, calm]);

  return (
    <div class={`demo${calm ? " is-still" : ""}`}>
      <div class="demo-stage" ref={stage} aria-hidden="true" inert>
        {children}
        <div class="demo-layer">
          <span ref={check} class="demo-check">
            <span class="demo-check__badge">
              <Icon name="check" size={22} />
            </span>
          </span>
          <span ref={ripple} class="demo-ripple" />
          <span ref={hand} class="demo-hand">
            <span ref={glove} class="demo-tap-glove">
              <Glove />
            </span>
          </span>
        </div>
      </div>
      <p class="demo-text">{text[locale]}</p>
    </div>
  );
}
