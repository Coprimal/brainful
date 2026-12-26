import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import preact from "@preact/preset-vite";
import { defineConfig } from "vitest/config";
import { lessMotionCss } from "./scripts/less-motion.ts";
import { levelData } from "./scripts/level-data.ts";
import doors from "./src/core/door-order.json";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const levelsEntry = path("levels/index.ts");

// The worker tests' D1 gets migrations/ through test/worker/setup.ts.
const migrations = await readD1Migrations(path("migrations"));

// `BRAINFUL_PORT=5174 pnpm dev`: a second dev server beside the one on 5173.
const devPort = process.env.BRAINFUL_PORT;
const port = Number(devPort || 5173);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`BRAINFUL_PORT is not a port: ${devPort}`);
}

// `VITE_BLIND=<folder> BRAINFUL_PORT=5176 pnpm dev`: plays the levels/ of that
// folder and hides how hard they are (src/client/level/verdict.ts).
const blind = process.env.VITE_BLIND;
if (blind && !existsSync(path(`${blind}/levels`))) {
  throw new Error(`VITE_BLIND has no levels/: ${blind}`);
}

export default defineConfig(({ command }) => ({
  // App plugins only for dev and build: under Vitest, cloudflare() would load
  // the real .dev.vars and start a dev Worker that no test uses.
  // persistState is pinned: scripts/d1-local.ts (`pnpm db:local`) writes the
  // local D1 database into the same directory (the plugin adds `v3/` to it).
  plugins: process.env.VITEST
    ? []
    : [
        levelData(path("."), blind ? path(blind) : undefined),
        preact(),
        cloudflare({
          persistState: { path: ".cloudflare/state" },
          // The dev server only: a build keeps cloudflare.config.ts's origin.
          config:
            devPort && command === "serve"
              ? (loaded) => ({
                  ...loaded,
                  worker: {
                    ...loaded.worker,
                    env: {
                      ...loaded.worker.env,
                      APP_ORIGIN: {
                        type: "text",
                        value: `http://localhost:${port}`,
                      },
                      // `BRAINFUL_ADMIN=0`: that one opens as a player.
                      ...(process.env.BRAINFUL_ADMIN === "0"
                        ? { DEV_ADMIN: { type: "text", value: "0" } }
                        : {}),
                    },
                  },
                })
              : undefined,
        }),
      ],
  define: { __DOORS__: doors.length },
  css: { postcss: { plugins: [lessMotionCss()] } },
  resolve: { alias: { "~levels": levelsEntry } },
  server: { host: "localhost", port, strictPort: true },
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
}));
