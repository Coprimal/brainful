import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
  worker: {
    name: "brainful",
    compatibilityDate: "2026-11-27",
    entrypoint,
    workersDev: false,
    // Applied at a deploy.
    domains: ["brainful.win"],
    assets: {
      // Players' levels for their link previews (src/worker/share-page.ts);
      // never all of /play/*, the official levels need no worker.
      runWorkerFirst: ["/api/*", "/play/made-*"],
      notFoundHandling: "single-page-application",
    },
    env: {
      APP_ORIGIN: bindings.text(
        mode === "production"
          ? "https://brainful.win"
          : "http://localhost:5173",
      ),
      ASSETS: bindings.assets(),
      // Without an id it is the local one, simulated in .cloudflare/state. A
      // build for this Mac (`pnpm prod`) drops the id again in vite.config.ts.
      DB: bindings.d1({
        name: "brainful-db",
        ...(mode === "production"
          ? { id: "8cd6e0a8-3262-4884-979b-af6a9cf2c97e" }
          : {}),
      }),
      // The owner's admin password (src/worker/admin.ts); see .dev.vars.example.
      ADMIN_PASSWORD: bindings.secret(),
      // Sign-in (src/worker/auth.ts): a provider without both is off.
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      GITHUB_CLIENT_ID: bindings.secret(),
      GITHUB_CLIENT_SECRET: bindings.secret(),
      // Mail to the owner when a type's reserve of levels runs low
      // (src/worker/release.ts): without both addresses none is sent.
      NOTICES: bindings.sendEmail(),
      NOTICE_TO: bindings.secret(),
      NOTICE_FROM: bindings.secret(),
      // Sign-in as a test player, and admin mode without a password:
      // `pnpm dev` only, never in a build.
      ...(mode === "development"
        ? { DEV_LOGIN: bindings.text("1"), DEV_ADMIN: bindings.text("1") }
        : {}),
      // API calls per address (src/worker/index.ts).
      API_CALLS: bindings.rateLimit({
        namespace: "1002",
        simple: { limit: 200, period: 60 },
      }),
      // Admin login tries per address.
      ADMIN_LOGINS: bindings.rateLimit({
        namespace: "1001",
        simple: { limit: 5, period: 60 },
      }),
      // Passkey sign-ins per address: asking for a challenge and answering it
      // each count as one.
      SIGN_INS: bindings.rateLimit({
        namespace: "1003",
        simple: { limit: 20, period: 60 },
      }),
    },
  },
}));
