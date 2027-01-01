import { defineConfig } from "cf/config";
import * as entrypoint from "./worker.ts" with { type: "cf-worker" };

// The probe of ../cpu.ts, never the site: a Worker of its own that lives for
// minutes and holds nothing. So no domain and no binding here.
export default defineConfig({
  worker: {
    name: "brainful-scale",
    compatibilityDate: "2026-11-27",
    entrypoint,
    workersDev: true,
    // Its requests show their CPU time.
    observability: { enabled: true },
  },
});
