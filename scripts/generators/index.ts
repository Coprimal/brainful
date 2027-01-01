// The puzzle types that a program can make levels of, for
// `pnpm levels:generate`: each file here that is named after a type.
import { readdirSync } from "node:fs";
import { registry } from "../../src/core/registry.ts";
import type { Generator } from "../level-generator.ts";

const types = readdirSync(new URL(".", import.meta.url))
  .filter((name) => name.endsWith(".ts"))
  .map((name) => name.slice(0, -".ts".length))
  .filter((name) => Object.hasOwn(registry, name))
  .sort();

/**
 * A maker per type, called once for each batch: a generator may remember what
 * it has made, and must not take that into the next batch.
 */
export const generators: Readonly<Record<string, () => Generator>> =
  Object.fromEntries(
    await Promise.all(
      types.map(async (type) => {
        const { maker }: { maker?: () => Generator } = await import(
          /* @vite-ignore */ `./${type}.ts`
        );
        if (!maker) throw new Error(`${type}.ts exports no \`maker\``);
        return [type, maker] as const;
      }),
    ),
  );
