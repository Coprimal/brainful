import "./shapes.css";

// The pegs board's drawings, in their cell (0..1), shared by the view and the
// guide: a hole and a peg.

export const Hole = () => (
  <circle class="pegs-hole" cx={0.5} cy={0.5} r={0.17} />
);

export function Peg({ class: cls }: { class?: string }) {
  return (
    <g class={cls ? `pegs-peg ${cls}` : "pegs-peg"}>
      <circle cx={0.5} cy={0.5} r={0.34} />
      <path class="pegs-peg__shine" d="M0.29 0.47A0.22 0.22 0 0 1 0.47 0.29" />
    </g>
  );
}
