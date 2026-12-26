import { Cut, Hole, type MedalShape } from "./Medal";

/** The shape of each badge's `icon`; a puzzle type brings its own (`medal`). */
export const SHAPES: Readonly<Record<string, MedalShape>> = {
  check: {
    body: <circle cx="48" cy="38" r="33" />,
    mark: <Cut d="M33 39L44 50L64 28" width={8} />,
  },
  bulb: {
    body: (
      <path d="M48 5C28 5 15 18 15 35C15 53 31 56 33 72H63C65 56 81 53 81 35C81 18 68 5 48 5Z" />
    ),
  },
  heart: {
    body: (
      <path d="M48 71C22 54 12 42 12 26C12 13 21 6 31 6C39 6 45 10 48 17C51 10 57 6 65 6C75 6 84 13 84 26C84 42 74 54 48 71Z" />
    ),
  },
  share: {
    body: (
      <>
        <path d="M84 6L10 35L33 46L42 71L54 56L71 65Z" />
        <Cut d="M82 8L36 47" />
      </>
    ),
  },
  trophy: {
    body: (
      <>
        <path d="M26 5H70V13H84C84 31 76 41 64 44C60 50 56 53 53 54V62H62C66 62 68 66 68 71H28C28 66 30 62 34 62H43V54C40 53 36 50 32 44C20 41 12 31 12 13H26Z" />
        <Hole d="M19 20H26V34C22 32 20 27 19 20ZM77 20H70V34C74 32 76 27 77 20Z" />
      </>
    ),
  },
  compass: {
    body: <circle cx="48" cy="38" r="33" />,
    mark: <Hole d="M61 25L53 43L35 51L43 33Z" />,
  },
  door: {
    body: (
      <path d="M12 71V62H22V28C22 13 33 4 48 4C63 4 74 13 74 28V62H84V71Z" />
    ),
    mark: (
      <Hole d="M48 25A8 8 0 0 1 52.5 39.6L55.5 53H40.5L43.5 39.6A8 8 0 0 1 48 25Z" />
    ),
  },
  leaf: {
    body: (
      <path d="M82 7C84 44 68 70 40 70C24 70 14 60 14 46C14 22 40 9 82 7Z" />
    ),
    mark: <Cut d="M25 60C35 45 48 33 63 24" width={4.5} />,
  },
  bolt: { body: <path d="M62 4L14 45H38L30 72L84 29H57Z" /> },
  mountain: {
    body: (
      <path d="M6 71L32 11C34 7 39 7 41 11L53 33L63 20C65 17 69 17 71 20L90 71Z" />
    ),
  },
  flame: {
    body: (
      <path d="M50 4C53 19 62 22 67 30C69 27 70 24 70 20C77 28 80 37 79 46C78 62 65 72 48 72C31 72 18 61 18 45C18 35 23 29 29 21C30 27 32 30 36 32C35 21 40 11 50 4Z" />
    ),
  },
  calendar: {
    body: (
      <>
        <rect x="14" y="11" width="68" height="60" rx="9" />
        <path d="M31 5V16M65 5V16" stroke-width="10" stroke-linecap="round" />
        <Cut d="M12 26H84" />
      </>
    ),
    mark: (
      <Hole d="M48 35L52.6 44.3L62.8 45.8L55.4 53L57.2 63.2L48 58.4L38.8 63.2L40.6 53L33.2 45.8L43.4 44.3Z" />
    ),
  },
  trio: {
    body: (
      <>
        <circle cx="48" cy="23" r="18" />
        <circle cx="29" cy="53" r="18" />
        <circle cx="67" cy="53" r="18" />
        <circle cx="48" cy="43" r="10" />
      </>
    ),
  },
  crown: {
    body: (
      <>
        <path d="M14 20L31 35L48 11L65 35L82 20L76 71H20Z" />
        <circle cx="14" cy="17" r="5" />
        <circle cx="48" cy="9" r="5" />
        <circle cx="82" cy="17" r="5" />
        <Cut d="M12 59H84" />
      </>
    ),
  },
  moon: {
    body: (
      <>
        <path d="M56 5C34 6 16 21 16 42C16 60 31 72 48 72C62 72 74 65 79 54C59 58 43 47 43 31C43 20 48 11 56 5Z" />
        <path d="M71 13L74.8 21.2L83 25L74.8 28.8L71 37L67.2 28.8L59 25L67.2 21.2Z" />
      </>
    ),
  },
  clock: {
    body: (
      <>
        <circle cx="48" cy="42" r="29" />
        <rect x="41" y="3" width="14" height="12" rx="3" />
        <path d="M73 12L79 18" stroke-width="8" stroke-linecap="round" />
      </>
    ),
    mark: <Hole d="M48 42V25A17 17 0 0 1 65 42Z" />,
  },
  star: {
    body: (
      <path d="M48 5L60.3 25L83.2 30.6L68 48.5L69.7 71.9L48 63L26.3 71.9L28 48.5L12.8 30.6L35.7 25Z" />
    ),
  },
  brain: {
    body: (
      <>
        <path d="M46 8C38 3 27 8 27 18C16 19 11 31 17 39C10 48 17 60 28 60C31 70 41 72 46 69ZM50 8C58 3 69 8 69 18C80 19 85 31 79 39C86 48 79 60 68 60C65 70 55 72 50 69Z" />
        <Cut d="M26 32C32 30 36 34 34 40M70 32C64 30 60 34 62 40M30 53C34 53 37 51 38 48M66 53C62 53 59 51 58 48" />
      </>
    ),
  },
  shield: {
    body: <path d="M48 5L80 14V38C80 55 66 66 48 72C30 66 16 55 16 38V14Z" />,
    mark: (
      <Hole d="M48 23L52.1 32.3L62.3 33.4L54.7 40.2L56.8 50.1L48 45L39.2 50.1L41.3 40.2L33.7 33.4L43.9 32.3Z" />
    ),
  },
  rocket: {
    body: (
      <path d="M48 3C62 12 70 27 67 43L81 55V70L61 62H35L15 70V55L29 43C26 27 34 12 48 3Z" />
    ),
    mark: <Hole d="M48 23A6 6 0 1 1 48 35A6 6 0 1 1 48 23Z" />,
  },
  pinwheel: {
    body: (
      <path d="M48 38C48 18 60 6 80 6C80 26 68 38 48 38C68 38 80 50 80 70C60 70 48 58 48 38C48 58 36 70 16 70C16 50 28 38 48 38C28 38 16 26 16 6C36 6 48 18 48 38Z" />
    ),
  },
  sun: {
    body: (
      <>
        <circle cx="48" cy="38" r="19" />
        <path
          d="M72.9 48.3L77.6 50.2M58.3 62.9L60.2 67.6M37.7 62.9L35.8 67.6M23.1 48.3L18.4 50.2M23.1 27.7L18.4 25.8M37.7 13.1L35.8 8.4M58.3 13.1L60.2 8.4M72.9 27.7L77.6 25.8"
          stroke-width="8"
          stroke-linecap="round"
        />
      </>
    ),
  },
  cup: {
    body: (
      <>
        <path d="M14 22H68V50C68 62 60 71 48 71H34C22 71 14 62 14 50Z" />
        <path d="M70 32H75C84 32 84 52 70 52" fill="none" stroke-width="7" />
        <path d="M31 7V12M51 7V12" stroke-width="6" stroke-linecap="round" />
      </>
    ),
  },
  target: {
    body: <circle cx="48" cy="38" r="33" />,
    mark: (
      <>
        <Cut d="M48 19A19 19 0 1 1 48 57A19 19 0 1 1 48 19Z" width={5} />
        <Hole d="M48 32A6 6 0 1 1 48 44A6 6 0 1 1 48 32Z" />
      </>
    ),
  },
  stairs: { body: <path d="M12 71V50H26V28H55V6H84V71Z" /> },
  hourglass: {
    body: (
      <>
        <path d="M21 5H75V16C75 28 63 32 57 38C63 44 75 48 75 60V71H21V60C21 48 33 44 39 38C33 32 21 28 21 16Z" />
        <Cut d="M18 15H78M18 61H78" />
      </>
    ),
  },
  comet: {
    body: (
      <>
        <circle cx="59" cy="49" r="22" />
        <path
          d="M36 7L56 22M15 9L40 30M12 34L30 48"
          stroke-width="8"
          stroke-linecap="round"
        />
      </>
    ),
  },
  gift: {
    body: (
      <>
        <path d="M12 21H84V34H79V71H17V34H12Z" />
        <path d="M48 20C42 2 24 2 27 13C29 19 38 20 48 20C58 20 67 19 69 13C72 2 54 2 48 20Z" />
        <Cut d="M10 36H86" />
      </>
    ),
  },
  palette: {
    body: (
      <>
        <path d="M48 5C26 5 11 19 11 38C11 58 27 71 46 71C54 71 55 64 52 60C48 54 52 49 59 49H70C80 49 85 43 85 34C85 17 69 5 48 5Z" />
        <Hole d="M27 32A4 4 0 1 1 27 40A4 4 0 1 1 27 32ZM37 17A4 4 0 1 1 37 25A4 4 0 1 1 37 17ZM60 16A4 4 0 1 1 60 24A4 4 0 1 1 60 16ZM72 28A4 4 0 1 1 72 36A4 4 0 1 1 72 28Z" />
      </>
    ),
  },
  snowflake: {
    body: <circle cx="48" cy="38" r="33" />,
    mark: (
      <Cut d="M48 38L48 15M48 24L41.9 18.9M48 24L54.1 18.9M48 38L67.9 26.5M60.1 31L61.5 23.1M60.1 31L67.6 33.7M48 38L67.9 49.5M60.1 45L67.6 42.3M60.1 45L61.5 52.9M48 38L48 61M48 52L54.1 57.1M48 52L41.9 57.1M48 38L28.1 49.5M35.9 45L34.5 52.9M35.9 45L28.4 42.3M48 38L28.1 26.5M35.9 31L28.4 33.7M35.9 31L34.5 23.1" />
    ),
  },
  key: {
    body: (
      <>
        <circle cx="31" cy="26" r="20" />
        <path d="M44 39L74 67" stroke-width="13" stroke-linecap="round" />
        <path d="M58 54L69 43M70 65L81 54" stroke-width="9" />
        <Hole d="M26 15A6 6 0 1 1 26 27A6 6 0 1 1 26 15Z" />
      </>
    ),
  },
};
