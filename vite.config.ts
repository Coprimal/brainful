import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import preact from "@preact/preset-vite";
import { defineConfig } from "vitest/config";
import { levelData } from "./scripts/level-data.ts";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const levelsEntry = path("levels/index.ts");

export default defineConfig({
  // App plugins only for dev and build: under Vitest, cloudflare() would load
  // the real .dev.vars and start a dev Worker that no test uses.
  // persistState is pinned so local D1 tooling can share the same directory
  // (the plugin adds `v3/` to it).
  plugins: process.env.VITEST
    ? []
    : [
        levelData(path(".")),
        preact(),
        cloudflare({ persistState: { path: ".cloudflare/state" } }),
      ],
  resolve: { alias: { "~levels": levelsEntry } },
  server: { host: "localhost", port: 5173, strictPort: true },
  build: { manifest: true },
  test: {
    passWithNoTests: true,
    projects: [
      {
        resolve: { alias: { "~levels": levelsEntry } },
        test: {
          name: "core",
          environment: "node",
          include: [
            "test/core/**/*.test.ts",
            "test/scripts/**/*.test.ts",
            "test/client/**/*.test.ts",
            "test/worker/**/*.test.ts",
          ],
        },
      },
    ],
  },
});
