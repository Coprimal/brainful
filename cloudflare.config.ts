import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

export default defineConfig(() => ({
  worker: {
    name: "brainful",
    compatibilityDate: "2026-11-27",
    entrypoint,
    workersDev: false,
    assets: {
      runWorkerFirst: ["/api/*"],
      notFoundHandling: "single-page-application",
    },
    env: {
      APP_ORIGIN: bindings.text("http://localhost:5173"),
      // Local only: simulated in .cloudflare/state, no production id yet.
      DB: bindings.d1({ name: "brainful-db" }),
    },
  },
}));
