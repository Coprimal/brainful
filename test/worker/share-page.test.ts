import { env as testEnv } from "cloudflare:workers";
import { beforeEach, expect, it, vi } from "vitest";
import { levelType } from "../../src/core/registry.ts";
import {
  board,
  call,
  draft,
  post,
  publish,
  signIn,
  withEnv,
} from "./helpers.ts";

const [html = ""] = Object.values(
  import.meta.glob<string>("../../index.html", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
);

// The page as the site's files give it.
const fetchPage = vi.fn(
  async (_: URL) =>
    new Response(html, { headers: { "Content-Type": "text/html", ETag: "1" } }),
);
const site = withEnv({ DEV_LOGIN: "1", ASSETS: { fetch: fetchPage } });

/** What a site that shows a link reads: the tags, and how many scripts. */
async function read(res: Response) {
  const tags: Record<string, string> = {};
  let scripts = 0;
  await new HTMLRewriter()
    .on("meta[property]", {
      element(e) {
        tags[e.getAttribute("property") ?? ""] =
          e.getAttribute("content") ?? "";
      },
    })
    .on("script", {
      element() {
        scripts++;
      },
    })
    .transform(res)
    .text();
  return { tags, scripts };
}
const general = await read(new Response(html));

let cookie: string;
let id: string;
const setTitle = (title: string) =>
  testEnv.DB.prepare("UPDATE creations SET title = ? WHERE id = ?")
    .bind(title, id)
    .run();

beforeEach(async () => {
  vi.clearAllMocks();
  await testEnv.DB.prepare("DELETE FROM creations").run();
  cookie = await signIn("Ann");
  const path = await draft(cookie);
  expect((await publish(path, cookie)).status).toBe(200);
  id = path.split("/").at(-1) ?? "";
});

it("names the level in the tags", async () => {
  await setTitle("Two ways");
  const res = await call(`/play/${id}?play=1`, {}, site);
  expect(res.status).toBe(200);
  expect(res.headers.get("ETag")).toBeNull();
  const { tags } = await read(res);
  expect(tags["og:title"]).toBe("Two ways · Brainful");
  const [name, difficulty] = tags["og:description"]?.split(" · ") ?? [];
  expect(name).toBe(levelType(board.type)?.englishName);
  expect(difficulty).toMatch(/^(Easy|Medium|Hard)$/);
  expect(tags["og:description"]).toMatch(/ · by .+/);
  expect(tags["og:image"]).toBe("http://localhost:5173/logo.png");
  expect(tags["og:type"]).toBe(general.tags["og:type"]);
});

it("keeps a title inside its attribute", async () => {
  await setTitle(`"><script>alert(1)</script><meta x='`);
  const { tags, scripts } = await read(await call(`/play/${id}`, {}, site));
  expect(scripts).toBe(general.scripts);
  expect(Object.keys(tags)).toEqual(Object.keys(general.tags));
  expect(tags["og:title"]).toContain("alert(1)");
});

it("keeps the general tags without a published level", async () => {
  const page = async (path: string, env = site) =>
    (await read(await call(path, {}, env))).tags;
  expect(await page("/play/made-000000000000")).toEqual(general.tags);
  // No possible ID: a mistyped link still opens the site.
  expect(await page("/play/made-short")).toEqual(general.tags);
  expect(await page(`/play/${id}/`)).toEqual(general.tags);
  await post(`/api/creations/${id}/withdraw`, {}, cookie);
  expect(await page(`/play/${id}`)).toEqual(general.tags);
});

it("still gives the page when the database fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const broken = {
    prepare() {
      throw new Error("down");
    },
  };
  const env = { ...site, DB: broken } as unknown as Env;
  const res = await call(`/play/${id}`, {}, env);
  expect(res.status).toBe(200);
  expect((await read(res)).tags).toEqual(general.tags);
});

it("needs no calls of the API's limit, and answers only a request to read", async () => {
  const full = { limit: async () => ({ success: false }) };
  const env = { ...site, API_CALLS: full } as unknown as Env;
  expect((await call(`/play/${id}`, { method: "HEAD" }, env)).status).toBe(200);
  fetchPage.mockClear();
  expect((await call(`/play/${id}`, { method: "POST" }, site)).status).toBe(
    403,
  );
  expect(fetchPage).not.toHaveBeenCalled();
});
