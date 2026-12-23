import "./ui.css";

// 24x24, stroke 2, round caps and joins; drawn with currentColor.
const PATHS = {
  star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  heart:
    "M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z",
  flame:
    "M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.3 2-4.3.3 1.3 1 2 1.8 2.3C10.5 8 11 5.5 12 3z",
  snowflake: "M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17h.01",
  share: "M12 15V4M8 7.5l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7",
  send: "M20.5 3.5L3.5 9.5l7 4 4 7zM10.5 13.5l10-10",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  minus: "M5 12h14",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  keyboard:
    "M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 10h.01M11 10h.01M15 10h.01M8 14h8",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  reset: "M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5",
  trophy:
    "M8 4h8v6a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8",
  badge: "M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8.5 14L7 21l5-3 5 3-1.5-7",
  shuffle:
    "M3 7h3c4 0 5 10 9 10h5M17 14l3 3-3 3M3 17h3c1 0 1.8-.5 2.5-1.3M14 8.5C14.7 7.6 15.7 7 17 7h3M17 4l3 3-3 3",
  calendar:
    "M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM4 10h16M8 3v4M16 3v4",
  home: "M4 11l8-7 8 7M6 9.5V19a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5M10 20v-6h4v6",
  bag: "M6 8h12l1 11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM9 10V7a3 3 0 0 1 6 0v3",
  pencil:
    "M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20a7.5 7.5 0 0 1 15 0",
  trail: "M4 19h6v-6h5V7h5M4 19h.01M20 7h.01",
  sudoku:
    "M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 12h16M9.3 5v14M14.7 5v14",
  balance:
    "M8 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM14.5 12.5h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5zM4.5 15.5h5M4.5 18.5h5",
  gems: "M8 5h8l4 4.5-8 10-8-10zM4 9.5h16M9.5 9.5L12 19.5l2.5-10M8 5l1.5 4.5L12 5l2.5 4.5L16 5",
  blocks:
    "M5.5 4h5a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 4 12.5v-7A1.5 1.5 0 0 1 5.5 4zM14.5 4h4A1.5 1.5 0 0 1 20 5.5v2A1.5 1.5 0 0 1 18.5 9h-4A1.5 1.5 0 0 1 13 7.5v-2A1.5 1.5 0 0 1 14.5 4zM14.5 11h4a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-6a1.5 1.5 0 0 1 1.5-1.5zM5.5 16h5a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 4 18.5v-1A1.5 1.5 0 0 1 5.5 16z",
  lights:
    "M12 2.5v2M10 4.5h4v2h-4zM8.5 6.5h7A2.5 2.5 0 0 1 18 9v6a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 15V9a2.5 2.5 0 0 1 2.5-2.5zM12 6.5v11M10 17.5h4v2h-4zM12 19.5v2",
  nonogram: "M7 6h3v2h4V6h3v2h2v4h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5V8h2z",
  maze: "M4 9V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 20H6a2 2 0 0 1-2-2v-4M8 4v5M12 8v8M8 12h4M16 4v4M16 12v8",
  push: "M11 6.5h9v11h-9zM13.5 9h4v6h-4zM2.5 12H8M5.5 9L8.5 12l-3 3",
  pipes:
    "M4 5.5v7M4 7h6.5a6.5 6.5 0 0 1 6.5 6.5V20M4 11h6.5a2.5 2.5 0 0 1 2.5 2.5V20M11.5 20h7",
  fence: "M5 5h9v5h5v9H9v-5H5z",
  stroke: "M12 4l5 15.5L4 10h16L7 19.5z",
  slide: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM19.5 16.5H14M16 14.5l-2 2 2 2",
  patch: "M4 4h10v5h6v11H10v-5H4zM14 9v6h-4",
  scales: "M12 13l4 7H8zM5 11l14 4M2.5 9.5h6M15.5 13.5h6M16.5 13.5l1-6h2l1 6",
  river: "M3 15h18l-3 5H6zM11 3v12M11 4l7 8h-7M11 6l-5 6h5",
  answer:
    "M4 4h16v16H4zM9.5 9.7a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2.9-1.2 1.8M12 16.6v.1",
  robot:
    "M7 8h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM12 8V4.5M12 4.5h.01M9.5 12.5v1M14.5 12.5v1M2.5 12v3M21.5 12v3",
  mirror: "M12 3v18M9 6.5v11H3zM15 6.5v11h6z",
  sums: "M18 8V5H6l7 7-7 7h12v-3",
  link: "M6 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM18 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 9v7a4 4 0 0 0 4 4h4a4 4 0 0 0 4-4V9",
  knight:
    "M6.5 20h12M8.5 16.5c0-3.5 3-4 3.5-7-1.5 1.5-3 1-4 2-1 1-2.5.8-3.2-.3-.5-1 0-1.8.7-2.5L8 6l1-3 3 2c4 .5 6 4 5.5 8.5l-.5 3z",
  pyramid:
    "M9 4h6v5.5H9zM6 9.5h12V15H6zM12 9.5V15M3 15h18v5.5H3zM9 15v5.5M15 15v5.5",
  cards:
    "M8.5 7.500H17A2 2 0 0 1 19 9.500V19A2 2 0 0 1 17 21H8.500A2 2 0 0 1 6.5 19V9.500A2 2 0 0 1 8.5 7.500zM12.8 11.500l2.3 2.8-2.3 2.8-2.3-2.800zM7 4.500L15 3.2",
  roll: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8 8.5a.5 .5 0 1 0 1 0a.5 .5 0 1 0-1 0M11.5 12a.5 .5 0 1 0 1 0a.5 .5 0 1 0-1 0M15 15.5a.5 .5 0 1 0 1 0a.5 .5 0 1 0-1 0",
  pegs: "M4 13C5 4.500 17.500 4.500 19.500 12.500M21.300 8.800L19.600 12.800L15.700 11M12 13.500a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400z",
  shift:
    "M5 3.500h14v4H5zM5 16.500h14v4H5zM3 12h18M17.500 9.500L21 12l-3.500 2.500",
  swap: "M7.500 13.300a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400zM16.500 13.300a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400zM6.500 8.500C8.500 4.500 15.500 4.500 17.500 8.500M9.300 8.700L6.300 9.200L5.700 6.200M14.700 8.700L17.700 9.200L18.300 6.200",
  fleet:
    "M3 14h18l-2.500 5.500h-13zM6.500 14V10h11v4M9 10V5.500h2.500V10M14 10V7h2v3",
  sight:
    "M2.500 12C5 7.500 8.300 5.500 12 5.500S19 7.500 21.500 12C19 16.500 15.700 18.500 12 18.500S5 16.500 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  play: "M8 5l11 7-11 7z",
  step: "M6 5l9 7-9 7zM18.5 5v14",
  stop: "M7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z",
  latin: "M4 8l5 4-5 4M20 8l-5 4 5 4M12 4.5v15",
  erase:
    "M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7zM11.5 9.5l5 5M16.5 9.5l-5 5",
  more: "M12 4a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM12 18a1 1 0 1 0 0 2 1 1 0 0 0 0-2z",
  copy: "M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2",
  trash:
    "M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M10 11v5M14 11v5",
  flag: "M6 21V4M6 5h11.5l-2.5 4 2.5 4H6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  globe:
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3z",
} as const;

export type IconName = keyof typeof PATHS;

/** Every icon, for the styleguide. */
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

type IconProps = {
  name: IconName;
  size?: number;
  /** Fills the shape (used for the favorite heart). */
  filled?: boolean;
  /** Accessible name; without it the icon is decorative (aria-hidden). */
  title?: string;
  class?: string;
};

export function Icon({
  name,
  size = 24,
  filled,
  title,
  class: cls,
}: IconProps) {
  return (
    <svg
      class={cls ? `icon ${cls}` : "icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : "true"}
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
