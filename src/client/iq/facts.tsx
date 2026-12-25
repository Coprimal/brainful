import type { ComponentChildren } from "preact";

// The small pictures of what a test is like, on /iq. Flat, in the logo's colors.

const Picture = ({ children }: { children: ComponentChildren }) => (
  <svg
    viewBox="0 0 48 48"
    width="44"
    height="44"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

/** 25 of a clock's 60 minutes. */
export const ClockArt = () => (
  <Picture>
    <circle cx="24" cy="24" r="21" fill="var(--sky-100)" />
    <path d="M24 24V6A18 18 0 0 1 33 39.6Z" fill="var(--sky)" />
    <path
      d="M24 10V24L30 34.4"
      fill="none"
      stroke="var(--navy)"
      stroke-width="3.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </Picture>
);

/** One day of a calendar. */
export const WeekArt = () => (
  <Picture>
    <rect x="5" y="8" width="38" height="36" rx="8" fill="var(--mint-100)" />
    <path
      d="M5 19V16A8 8 0 0 1 13 8H35A8 8 0 0 1 43 16V19Z"
      fill="var(--mint)"
    />
    <path
      d="M15 4V11M33 4V11"
      stroke="var(--navy)"
      stroke-width="3.5"
      stroke-linecap="round"
    />
    <path
      d="M14 27H14.01M24 27H24.01M34 27H34.01M14 36H14.01M34 36H34.01"
      stroke="var(--mint-200)"
      stroke-width="6"
      stroke-linecap="round"
    />
    <circle cx="24" cy="36" r="5" fill="var(--navy)" />
  </Picture>
);

/** A bolt. */
export const FastArt = () => (
  <Picture>
    <circle cx="24" cy="24" r="21" fill="var(--sun-100)" />
    <path
      d="M27 8L13 27H22.5L20.5 40L35 20.5H25Z"
      fill="var(--sun)"
      stroke="var(--sun)"
      stroke-width="2.5"
      stroke-linejoin="round"
    />
  </Picture>
);
