import {
  BISHOP,
  BISHOP_LINES,
  EYE,
  FOOT,
  HEAD,
  KING,
  KING_LINES,
  MANE,
  PAWN,
  QUEEN,
  QUEEN_LINES,
  ROOK,
  ROOK_LINES,
} from "../../board/chessmen.ts";
import { type Board, isDark, spot } from "./logic.ts";
import "./shapes.css";

// The chess board's drawings, in cell units, shared by the view and the guide:
// the dark squares, the marks on a square and the pieces.

const PATHS: Record<string, { d: string; lines?: string }> = {
  k: { d: KING, lines: KING_LINES },
  q: { d: QUEEN, lines: QUEEN_LINES },
  r: { d: ROOK, lines: ROOK_LINES },
  b: { d: BISHOP, lines: BISHOP_LINES },
  n: { d: HEAD + FOOT, lines: MANE },
  p: { d: PAWN },
};

/** A piece in its square (0..1): capitals are White's. */
export function Piece({ piece }: { piece: string }) {
  const kind = piece.toLowerCase();
  const { d, lines } = PATHS[kind] ?? { d: "" };
  return (
    <g
      class={kind === piece ? "chess-piece is-black" : "chess-piece"}
      transform="translate(.09 .08) scale(.0082)"
    >
      <path class="chess-piece__rim" d={d} />
      <path class="chess-piece__body" d={d} />
      {lines && <path class="chess-piece__lines" d={lines} />}
      {kind === "n" && <circle class="chess-piece__eye" {...EYE} />}
    </g>
  );
}

/** The dark squares, as one shape. */
export function DarkSquares({ b }: { b: Pick<Board, "w" | "h"> }) {
  const d = Array.from({ length: b.w * b.h }, (_, i) => {
    const { x, y } = spot(b, i);
    return isDark(b, i) ? `M${x} ${y}h1v1h-1z` : "";
  }).join("");
  return <path class="chess-dark" d={d} />;
}

/** A tint over square `i`: `last` a move just made, `way` one a piece can go
 * to, `check` a king that is attacked. */
export function Tint({
  b,
  i,
  kind,
}: {
  b: Pick<Board, "w">;
  i: number;
  kind: "last" | "way" | "check";
}) {
  const { x, y } = spot(b, i);
  return (
    <rect class={`chess-tint is-${kind}`} {...{ x, y }} width={1} height={1} />
  );
}

/** The mark of a square the picked piece can go to: a dot, or a ring round the
 * piece it would take. */
export function Way({
  b,
  i,
  takes,
}: {
  b: Pick<Board, "w">;
  i: number;
  takes: boolean;
}) {
  const { x, y } = spot(b, i);
  return (
    <circle
      class={takes ? "chess-way is-taking" : "chess-way"}
      cx={x + 0.5}
      cy={y + 0.5}
      r={takes ? 0.43 : 0.16}
    />
  );
}

/** In the corner of the black king's square: it was not mated. */
export const Missed = () => (
  <g class="chess-missed">
    <circle cx={0.82} cy={0.18} r={0.17} />
    <path d="M0.755 0.115L0.885 0.245M0.885 0.115L0.755 0.245" />
  </g>
);
