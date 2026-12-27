/** A level id. On its own, so the client can check one without loading zod. */
export const LEVEL_ID = /^[a-z][a-z0-9-]{2,31}$/;

/**
 * Whether a level was made by a program and lives in D1. No file in `levels/`
 * has such an id or a `no` from `GENERATED_FROM` on (`pnpm levels:check`), so
 * the two stores never collide.
 */
export const isGenerated = (id: string): boolean => id.startsWith("gen-");

/** The first `no` of the generated levels of a type. */
export const GENERATED_FROM = 101;
