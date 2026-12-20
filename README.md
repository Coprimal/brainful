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
pnpm levels:check   # validates levels/ and the manifest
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
