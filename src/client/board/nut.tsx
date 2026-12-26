import "./nut.css";

// The nut and the gem of the boards where a nut falls, in the board's units
// around 0 0. The guides draw them too, so nothing here has words (i18n).

export const Gem = () => (
  <g class="gem">
    <path d="M-12 -4L-7 -11H7L12 -4L0 11Z" />
    <path d="M-12 -4H12" />
  </g>
);

export const Nut = () => (
  <g class="nut">
    <path class="nut__body" d="M-12 -4C-12 9 -4 15 0 17C4 15 12 9 12 -4Z" />
    <path class="nut__cup" d="M-15 -3C-15 -13 -7 -15 0 -15S15 -13 15 -3Z" />
    <path class="nut__stem" d="M0 -14V-20" />
  </g>
);
