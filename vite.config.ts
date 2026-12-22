import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import preact from "@preact/preset-vite";
import { defineConfig } from "vitest/config";
import { levelData } from "./scripts/level-data.ts";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const levelsEntry = path("levels/index.ts");

// The worker tests' D1 gets migrations/ through test/worker/setup.ts.
const migrations = await readD1Migrations(path("migrations"));

export default defineConfig({
  // App plugins only for dev and build: under Vitest, cloudflare() would load
  // the real .dev.vars and start a dev Worker that no test uses.
  // persistState is pinned: scripts/d1-local.ts (`pnpm db:local`) writes the
  // local D1 database into the same directory (the plugin adds `v3/` to it).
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
          ],
          // The brute-force solver tests take over 5 s on a slow machine.
          testTimeout: 30_000,
        },
      },
      {
        mode: "test",
        // No env files at all (no .dev.vars): worker tests run only with the
        // bindings below, the same on every machine.
        envDir: false,
        resolve: { alias: { "~levels": levelsEntry } },
        plugins: [
          cloudflareTest({
            config: true,
            remoteBindings: false,
            miniflare: {
              bindings: {
                TEST_MIGRATIONS: migrations,
                GOOGLE_CLIENT_ID: "test-google-id",
                GOOGLE_CLIENT_SECRET: "test-google-secret",
                GITHUB_CLIENT_ID: "test-github-id",
                GITHUB_CLIENT_SECRET: "test-github-secret",
              },
            },
          }),
        ],
        test: {
          name: "worker",
          include: ["test/worker/**/*.test.ts"],
          setupFiles: ["test/worker/setup.ts"],
        },
      },
    ],
  },
});
