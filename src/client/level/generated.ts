/** Set by vite.config.ts: whether this site asks for the levels in D1. */
declare const __GENERATED__: boolean;

/**
 * Whether the generated levels come from the server. Not in a blind test
 * (`BLIND` in verdict.ts), which plays files only. This module imports nothing:
 * verdict.ts would bring in the game's store, which needs data.ts.
 */
export const GENERATED =
  __GENERATED__ && !(import.meta.env.DEV && !!import.meta.env.VITE_BLIND);
