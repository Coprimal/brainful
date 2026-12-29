# Brainful

Puzzle games for brain training: small, calm levels you play in the browser, in
fifteen languages: English, Vietnamese and thirteen more, Arabic from right to
left among them.

- More than 60 puzzle types on flat and 3D boards, in three difficulties
- Daily, weekly and monthly puzzles, doors to open one by one, a weekly IQ test
- Stars, streaks, badges and leaderboards; play as a guest or sign in
- An editor to make and publish your own levels

Built with Preact, TypeScript and Vite, on Cloudflare Workers and D1.

## Run it locally

You need Node 24 and pnpm 12.26. No Docker and no Cloudflare account.

```sh
nvm use
pnpm install
cp -n .dev.vars.example .dev.vars  # optional: admin password, sign-in, mail
pnpm db:local                      # local database: once, and after new migrations
pnpm dev                           # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev mode: admin mode is on, and "Dev login" on `/profile` signs in a test player |
| `pnpm prod` | The site as players see it, on the same address and database: stop `pnpm dev` first |
| `pnpm db:seed` | Fake players for the leaderboards; `--clear` removes them |
| `pnpm try:setup` | A separate try-out database with example generated levels |
| `pnpm try:dev`, `pnpm try:prod` | Dev and prod mode on that database, http://localhost:5175 |
| `pnpm test`, `pnpm lint`, `pnpm typecheck` | Tests, lint and types |

## Contribute

New levels and puzzle types are welcome: see [CONTRIBUTING.md](./CONTRIBUTING.md).
Translations have a folder for each language: see [lang/README.md](./lang/README.md).
