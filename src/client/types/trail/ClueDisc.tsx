/** A number on its disc, in cell units: for the view and the editor. */
export const ClueDisc = ({ n }: { n: number }) => (
  <g class="trail__clue-body">
    <circle class="trail__clue-disc" cx={0.5} cy={0.5} r={0.29} />
    <text
      class="trail__clue-num"
      x={0.5}
      y={0.5}
      text-anchor="middle"
      dominant-baseline="central"
      font-size={0.3}
      font-weight={700}
    >
      {n}
    </text>
  </g>
);
