# Brainful

Puzzle games for brain training: small, calm levels you play in the browser,
in English and Vietnamese. Preact 11 + preact-iso, TypeScript, Vite, Vitest,
Biome, on Cloudflare.

## Requirements

- Node 24 (`.nvmrc`; `nvm use`)
- pnpm 12.26 (`packageManager` in `package.json`)

## Run

```sh
pnpm install
pnpm dev            # local dev server
pnpm test           # vitest
pnpm levels:check   # validates every level file
pnpm levels:stamp   # publishes new levels: writes their number and date
pnpm lint           # biome + type-name check
pnpm typecheck
pnpm build
```

## Puzzle types

- Built (v0): `trail`
- Planned (Plan B): `sudoku6`, `balance`, `gems`, `blocks`, `lights`,
  `nonogram`, `maze`

Each type lives in `src/client/types/<type>/` and `src/core/types/<type>.ts`,
and is named only there and in the two registries
(`src/client/types/registry.ts`, `src/core/registry.ts`). `pnpm lint` enforces
this.

## Levels

One file per level: `levels/<type>/<id>.json`. A new level is that one file,
without `no` and `added`; `pnpm levels:stamp` writes them, once, after the
merge. `pnpm dev` shows unstamped levels too; a build leaves them out.

The client never loads the whole catalog: `scripts/level-data.ts` splits it
into `/data/types/<type>.json` (a light list) and `/data/levels/<id>.json`.

## Admin mode

`/admin` asks for a password and then shows a "Show solution" button on every
level. The worker checks it against the `ADMIN_PASSWORD` secret: copy
`.dev.vars.example` to `.dev.vars` and set it (at least 12 characters). Leave
it empty to keep admin mode off.
