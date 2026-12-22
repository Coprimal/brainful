import type { ComponentChildren } from "preact";
import { isLetter } from "../../../core/types/answer-sim.ts";
import { type Layout, ROW } from "./logic.ts";
import "../../board/board.css";
import "./shapes.css";

// The lines of the "answer" board, for the view and the guide: each letter is
// drawn as its own shape, about 0.72 wide around (0, 0).

const FORMS: Record<string, string> = {
  A: "M-0.36 0A0.36 0.36 0 1 1 0.36 0A0.36 0.36 0 1 1 -0.36 0Z",
  B: "M-0.32 -0.32H0.32V0.32H-0.32Z",
  C: "M0 -0.38L0.4 0.32H-0.4Z",
  D: "M0 -0.42L0.42 0L0 0.42L-0.42 0Z",
  E: "M0 -0.42L0.12 -0.15L0.41 -0.12L0.19 0.07L0.25 0.35L0 0.2L-0.25 0.35L-0.19 0.07L-0.41 -0.12L-0.12 -0.15Z",
  F: "M-0.2 -0.35H0.2L0.4 0L0.2 0.35H-0.2L-0.4 0Z",
};

/** A shape, with its number in it once that is known. */
export function Mark({ name, n }: { name: string; n?: number }) {
  const long = String(n).length;
  return (
    <g class={`answer-mark is-${name.toLowerCase()}`}>
      <path d={FORMS[name]} />
      {n !== undefined && (
        <text
          class="answer-mark__n"
          y={name === "C" ? 0.14 : 0.02}
          font-size={long > 2 ? 0.24 : 0.36}
        >
          {n}
        </text>
      )}
    </g>
  );
}

const SIGNS: Record<string, string> = { "-": "−" };
const classOf = (token: string) => {
  if (/^\d/.test(token)) return "answer-num";
  return token === "×" ? "answer-sign is-times" : "answer-sign";
};

export function Lines({
  l,
  numbers,
  children,
}: {
  l: Layout;
  /** The numbers shown in the shapes. */
  numbers?: ReadonlyMap<string, number>;
  /** The field, around (0, 0). */
  children?: ComponentChildren;
}) {
  const last = l.rows.length - 1;
  return (
    <>
      <rect class="answer-paper" width={l.w} height={l.h} rx={0.22} />
      <path
        class="answer-ask"
        d={`M0 ${last * ROW}H${l.w}V${l.h - 0.22}a0.22 0.22 0 0 1 -0.22 0.22H0.22a0.22 0.22 0 0 1 -0.22 -0.22Z`}
      />
      <path
        class="answer-rule"
        d={l.rows
          .slice(1)
          .map((_, i) => `M0 ${(i + 1) * ROW}H${l.w}`)
          .join("")}
      />
      <rect class="answer-frame" width={l.w} height={l.h} rx={0.22} />
      {l.rows.map((row, y) =>
        row.map(({ token, x }, i) => (
          <g
            key={`${y},${i}`}
            transform={`translate(${x} ${(y + 0.5) * ROW})`}
            style={{ "--i": String(y + i) }}
          >
            {token === "?" ? (
              children
            ) : isLetter(token) ? (
              <g class="answer-pop">
                <Mark name={token} n={numbers?.get(token)} />
              </g>
            ) : (
              <text class={classOf(token)}>{SIGNS[token] ?? token}</text>
            )}
          </g>
        )),
      )}
    </>
  );
}
