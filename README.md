# Brainful

Puzzle games for brain training: small, calm levels you play in the browser,
in English and Vietnamese.

- Eight puzzle types, three difficulties, timed levels, hints on the board.
- A Puzzle of the Day (double stars), a daily trio, a puzzle for the week and
  one for the month, and an archive of past days.
- Stars, streaks with freezes, badges, board themes, favorites, sharing.
- Play as a guest, or sign in to keep your progress and join the leaderboards.

Preact 11 + preact-iso, TypeScript, Vite, Vitest, Biome, on Cloudflare Workers
and D1. New levels are welcome: see [CONTRIBUTING.md](./CONTRIBUTING.md).

## Requirements

- Node 24 (`.nvmrc`; `nvm use`)
- pnpm 12.26 (`packageManager` in `package.json`)

## Run

```sh
pnpm install
pnpm db:local       # local database: once, and after a new migration
pnpm db:seed        # optional: 20 fake players on the local leaderboards
pnpm dev            # local dev server
pnpm test           # vitest
pnpm levels:check   # validates every level file
pnpm levels:stamp   # publishes new levels: writes their number and date
pnpm lint           # biome + type-name check
pnpm typecheck
pnpm build
```

## Puzzle types

| Type | Name | The puzzle |
| --- | --- | --- |
| `trail` | Trail | One line through every cell, meeting the numbers in order |
| `sudoku6` | Sudoku 6 | 1 to 6 in every row, column and box |
| `balance` | Balance | As many circles as squares, never three in a line |
| `gems` | Gems | One gem per row, column and region, none touching |
| `blocks` | Blocks | Rectangles as large as the number inside |
| `lights` | Lanterns | Taps that switch neighbours, to match a picture |
| `nonogram` | Pixel | Runs of cells that draw a picture |
| `maze` | Maze | Keys, doors and a way out |

Each type lives in `src/client/types/<type>/` and `src/core/types/<type>.ts`,
and is named only there and in the two registries
(`src/client/types/registry.ts`, `src/core/registry.ts`). `pnpm lint` enforces
this.

## Levels

One file per level: `levels/<type>/<id>.json`. A new level is that one file,
without `no` and `added`; `pnpm levels:stamp` writes them, once, after the
merge. `pnpm dev` shows unstamped levels too; a build leaves them out.
[CONTRIBUTING.md](./CONTRIBUTING.md) describes the file and each type's data.

The client never loads the whole catalog: `scripts/level-data.ts` splits it
into `/data/types/<type>.json` (a light list) and `/data/levels/<id>.json`.

## Admin mode

`/admin` asks for a password and then shows a "Show solution" button on every
level. The worker checks it against the `ADMIN_PASSWORD` secret: copy
`.dev.vars.example` to `.dev.vars` and set it (at least 12 characters). Leave
it empty to keep admin mode off.

The local site (`pnpm dev`, on `http://localhost`) is always in admin mode, no
password needed. `BRAINFUL_ADMIN=0 BRAINFUL_PORT=5174 pnpm dev` starts a second
one, on that port, without it: to try the site as a player.

The admin can make levels on `/create` without signing in. Those drafts belong
to the admin; a signed-in player sees their own there.

## Sign-in

Google and GitHub, in `src/worker/auth.ts`. A provider stays off until its
client id and secret are in `.dev.vars`; `.dev.vars.example` says where to
create them and which redirect URI to register. Only the provider's user id is
stored: no email, no name.

### Test user

`pnpm dev` has a ready test user, "Dev", with no password: "Sign in" on
`/profile`, then "Dev login (this computer only)". It is always the same player, kept in the local
database, and gets a random nickname. What you played as a guest moves to it.

For another test player, run this in the browser's console:

```js
await fetch("/api/auth/dev", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Test" }),
});
location.assign("/?signedIn=1");
```

It works only in development mode on `localhost`: anywhere else the server
answers 404 and the button is not there.

## Fake players

`pnpm db:seed` puts 20 fake players into the local database, to see the
leaderboards, the home page's top 5 and the player count filled in. Their stars
of this week and times of today are dated when it runs: run it again on another
day. `pnpm db:seed 130` makes more, to see the leaderboards' next pages. It
replaces only its own players; `pnpm db:seed --clear` removes them.
