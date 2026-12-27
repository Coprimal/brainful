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
import { gloveScale, type Kind } from "./drag.ts";
import { fitStage } from "./fitStage";
import { type DemoText, prefersStill } from "./script";
import { StepsContext } from "./steps";
import { Glove } from "./TraceDemo";
import { type Band, handAt, type Pt, runTap, type TapFrame } from "./tap";
import "./help.css";
import "./drag-demo.css";

// A guide's demo of a board played by dragging: the hand presses a cell, drags
// (an outline grows after it) and lets go, or taps. The motion runs on the tap
// demo's clock (tap.ts, drag.ts). The frames toggle classes and write
// transforms, never through a render:
//   data-tap="id"     a target (its centre);
//   data-after="i"    on (.is-on) once target i has landed ...
//   data-until="j"    ... until target j lands (none: until the fade);
//   data-live="i"     the outline of the drag that starts at target i, from
//                     cell data-a to cell data-b, growing as the hand moves;
//   data-pull="i"     what the drag that starts at target i carries along by
//                     (data-dx, data-dy) cells, or turns by data-turn degrees;
//                     it stays there until the fade;
//   data-band="i"     band i: .is-on while lit, .is-done after its flash.
// Reduced motion: every target landed, the hand on the last one, the check.

const cellOf = (s: string | null): Pt => {
  const [x, y] = (s ?? "0,0").split(",").map(Number);
  return [x ?? 0, y ?? 0];
};

const NO_BANDS: readonly Band[] = [];

export function DragDemo({
  locale,
  text,
  taps,
  kinds,
  bands = NO_BANDS,
  children,
}: {
  locale: Locale;
  text: DemoText;
  taps: readonly string[];
  kinds: readonly Kind[];
  bands?: readonly Band[];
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
    const num = (el: Element, attr: string) => {
      const v = el.getAttribute(attr);
      return v === null ? undefined : Number(v);
    };
    const shown = [...st.querySelectorAll<Element>("[data-after]")].map(
      (el) => [el, num(el, "data-after") ?? 0, num(el, "data-until")] as const,
    );
    const lives = [...st.querySelectorAll<SVGElement>("[data-live]")].map(
      (el) =>
        [
          el,
          num(el, "data-live") ?? 0,
          cellOf(el.getAttribute("data-a")),
          cellOf(el.getAttribute("data-b")),
        ] as const,
    );
    const pulls = [...st.querySelectorAll<SVGElement>("[data-pull]")].map(
      (el) =>
        [
          el,
          num(el, "data-pull") ?? 0,
          num(el, "data-dx") ?? 0,
          num(el, "data-dy") ?? 0,
          num(el, "data-turn") ?? 0,
        ] as const,
    );
    const lit = [...st.querySelectorAll<Element>("[data-band]")].map(
      (el) => [el, num(el, "data-band") ?? 0] as const,
    );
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
      gl.style.transform = `scale(${gloveScale(f, kinds)})`;
      const i = f.taps - 1;
      const at = pts[i];
      if (f.ripple >= 0 && at && kinds[i] === "tap") {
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
        for (const [el, from, until] of shown)
          el.classList.toggle(
            "is-on",
            !fading &&
              f.taps > from &&
              (until === undefined || f.taps <= until),
          );
        // A drag's outline: from its start cell to the cell the hand is
        // gliding over, while the hand is down.
        for (const [el, s, [ax, ay], [bx, by]] of lives) {
          const on = !fading && f.taps === s + 1;
          el.classList.toggle("is-on", on);
          if (!on) continue;
          const k = f.to === s + 1 ? f.k : 0;
          const fx = ax + (bx - ax) * k;
          const fy = ay + (by - ay) * k;
          el.style.transform = `translate(${Math.min(ax, fx)}px, ${Math.min(ay, fy)}px) scale(${Math.abs(fx - ax) + 1}, ${Math.abs(fy - ay) + 1})`;
        }
        for (const [el, s, dx, dy, turn] of pulls) {
          const k = fading || f.taps <= s ? 0 : f.taps > s + 1 ? 1 : f.k;
          const at = f.taps === s + 1 && f.to !== s + 1 ? 0 : k;
          el.style.transform = `translate(${dx * at}px, ${dy * at}px) rotate(${turn * at}deg)`;
        }
        for (const [el, i] of lit) {
          const b = f.bands[i];
          el.classList.toggle("is-on", b === "on" || b === "done");
          el.classList.toggle("is-done", b === "done" || b === "after");
        }
        targets.forEach((el, i) => {
          el?.classList.toggle(
            "is-pressed",
            kinds[i] === "tap" &&
              f.phase === "press" &&
              f.to === i &&
              f.press > 0.3,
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
  }, [replay, taps, kinds, bands, calm]);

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

/** A drag's outline: from cell `a` to cell `b`, from target `at` on. */
export function DemoLive({
  at,
  a,
  b,
}: {
  at: number;
  a: readonly [number, number];
  b: readonly [number, number];
}) {
  return (
    <rect
      class="drag-demo__live"
      data-live={String(at)}
      data-a={a.join()}
      data-b={b.join()}
      width={1}
      height={1}
      vector-effect="non-scaling-stroke"
    />
  );
}

/** A target of the hand: cell (x, y). */
export function DemoTarget({ id, x, y }: { id: string; x: number; y: number }) {
  return (
    <rect
      class="drag-demo__tap"
      data-tap={id}
      x={x + 0.04}
      y={y + 0.04}
      width={0.92}
      height={0.92}
    />
  );
}
