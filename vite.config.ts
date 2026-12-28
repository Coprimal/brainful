import { existsSync } from "node:fs";
import { resolve } from "node:path";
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

// `BRAINFUL_LOCAL=1 pnpm build`: a build to serve on this Mac (`pnpm prod`).
const local = process.env.BRAINFUL_LOCAL === "1";

// `VITE_BLIND=<folder> BRAINFUL_PORT=5176 pnpm dev`: plays the levels/ of that
// folder and hides how hard they are (src/client/level/verdict.ts).
const blind = process.env.VITE_BLIND;
if (blind && !existsSync(path(`${blind}/levels`))) {
  throw new Error(`VITE_BLIND has no levels/: ${blind}`);
}

// `BRAINFUL_STATE=<folder> pnpm dev` (or `pnpm prod`): on another local
// database, the same as in scripts/local-db.ts.
const state = process.env.BRAINFUL_STATE;
if (state?.trim() === "") {
  throw new Error("BRAINFUL_STATE is empty: it takes a folder");
}

// The same address for the dev server and for the preview of a build.
const server = { host: "localhost", port, strictPort: true };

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
          persistState: { path: resolve(state ?? path(".cloudflare/state")) },
          // The origin of this Mac's port, for a dev server with BRAINFUL_PORT
          // and for a BRAINFUL_LOCAL build: a preview does not run this hook,
          // so the build output has to hold the origin. Any other build keeps
          // cloudflare.config.ts's origin.
          config: (command === "serve" ? devPort : local)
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
                    // A build for this Mac stays on the local database: with
                    // an id, that database would be another file.
                    ...(local
                      ? { DB: { type: "d1" as const, name: "brainful-db" } }
                      : {}),
                    // `BRAINFUL_ADMIN=0`: that dev server opens as a player.
                    ...(command === "serve" &&
                    process.env.BRAINFUL_ADMIN === "0"
                      ? { DEV_ADMIN: { type: "text", value: "0" } }
                      : {}),
                  },
                },
              })
            : undefined,
        }),
      ],
  define: {
    __DOORS__: doors.length,
    // `BRAINFUL_GENERATED=1 pnpm build`: with the levels in the database
    // (src/client/level/generated.ts).
    __GENERATED__:
      command === "serve" || process.env.BRAINFUL_GENERATED === "1",
  },
  css: { postcss: { plugins: [lessMotionCss()] } },
  resolve: { alias: { "~levels": levelsEntry } },
  server,
  preview: server,
  build: { manifest: true },
  test: {
    passWithNoTests: true,
    projects: [
      {
        define: { __GENERATED__: true },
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
