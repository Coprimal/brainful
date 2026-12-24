import { isCreationId } from "../core/creation.ts";
import { levelType } from "../core/registry.ts";
import { logError } from "./api.ts";

// A player's level, `/play/made-…`: the same page as everywhere, only its tags
// for link previews name the level. Every other page is served without the
// worker (`runWorkerFirst` in cloudflare.config.ts).

/** A request for a page, not for the API; also when no level can have this ID. */
export const isPlayPage = (request: Request) =>
  (request.method === "GET" || request.method === "HEAD") &&
  new URL(request.url).pathname.startsWith("/play/");

type Tags = Record<string, string>;

async function tagsOf(request: Request, env: Env): Promise<Tags | null> {
  const id = new URL(request.url).pathname.slice("/play/".length);
  if (!isCreationId(id)) return null;
  const row = await env.DB.prepare(
    `SELECT c.type, c.title, c.difficulty,
       coalesce(p.nickname, '') AS author
     FROM creations c LEFT JOIN players p ON p.id = c.player_id
     WHERE c.id = ? AND c.status = 'published'`,
  )
    .bind(id)
    .first<Record<"type" | "title" | "difficulty" | "author", string>>();
  if (!row) return null;
  const name = levelType(row.type)?.englishName ?? "Puzzle";
  const difficulty = row.difficulty.replace(/^./, (c) => c.toUpperCase());
  const by = row.author && ` · by ${row.author}`; // empty: account deleted
  return {
    "og:title": `${row.title || "Untitled"} · Brainful`,
    "og:description": `${name} · ${difficulty}${by}. Can you solve this one?`,
    // Many sites take no relative address; index.html cannot know the origin.
    "og:image": new URL("/logo.png", env.APP_ORIGIN).href,
  };
}

export async function sharePage(request: Request, env: Env): Promise<Response> {
  // By its own address and without the browser's headers: a 304 would leave the
  // page with the tags it had before.
  const [page, tags] = await Promise.all([
    env.ASSETS.fetch(new URL("/", request.url)),
    tagsOf(request, env).catch((e) => {
      logError(e);
      return null; // the general tags
    }),
  ]);
  if (!tags) return page;
  const changed = new Response(page.body, page);
  changed.headers.delete("ETag"); // that of the page without the level
  // Titles and names are players' text: only ever a value, never markup.
  return new HTMLRewriter()
    .on("meta[property]", {
      element(meta) {
        const content = tags[meta.getAttribute("property") ?? ""];
        if (content !== undefined) meta.setAttribute("content", content);
      },
    })
    .transform(changed);
}
