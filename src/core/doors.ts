// The doors: one fixed row of levels, opened one by one. A door is played as
// the pseudo level `door-<n>`. Only the server knows the level behind it, so
// nothing here may import door-order.json: the client uses this module too.

/** How many doors a guest can open before signing in. */
export const GUEST_DOORS = 3;

/** How many hints a door sells. */
export const DOOR_HINTS = 3;

export const doorId = (n: number): string => `door-${n}`;

/** The number in a door's id; null for any other id. */
export function doorNo(id: string): number | null {
  const no = /^door-([1-9]\d*)$/.exec(id)?.[1];
  return no === undefined ? null : Number(no);
}

/** How many doors are open: the solved ones from door 1 on, without a gap. */
export function doorsOpened(solves: Readonly<Record<string, unknown>>): number {
  let n = 0;
  while (Object.hasOwn(solves, doorId(n + 1))) n++;
  return n;
}

/**
 * How many levels are solved. On an account a door also solves the level
 * behind it; a guest has only the door's own row.
 */
export const levelsSolved = (
  solves: Readonly<Record<string, unknown>>,
  account: boolean,
): number => Object.keys(solves).length - (account ? doorsOpened(solves) : 0);
