import { env as testEnv } from "cloudflare:workers";
import { expect, it } from "vitest";
import {
  isAvatar,
  PICTURE_MAX,
  PICTURE_SIDE,
  pictureId,
} from "../../src/core/avatar.ts";
import {
  cookieOf,
  del,
  get,
  idOf,
  patch,
  post,
  signIn,
  withEnv,
} from "./helpers.ts";

/** What the check looks at of a JPEG: a first segment, the frame, the rest. */
function jpeg(width = PICTURE_SIDE, height = width, length = 400): string {
  const head = [
    ...[0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2], // a segment to step over
    ...[0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8],
    ...[width & 255, 1, 1, 0x11, 0],
  ];
  const bytes = new Uint8Array(length);
  bytes.set(head.slice(0, length));
  return btoa(String.fromCharCode(...bytes));
}

const save = (cookie: string, data: unknown = jpeg()) =>
  post("/api/me/picture", { data }, cookie);
const avatarOf = async (cookie: string) =>
  ((await (await get("/api/me", cookie)).json()) as { avatar: string }).avatar;
const pathOf = (avatar: string) => `/api/pictures/${pictureId(avatar)}`;
const count = async (cookie: string) =>
  testEnv.DB.prepare("SELECT count(*) AS n FROM pictures WHERE player_id = ?")
    .bind(await idOf(cookie))
    .first("n");

it("takes a picture as the avatar and serves it to everybody", async () => {
  const cookie = await signIn("Pia");
  const res = await save(cookie);
  expect(res.status).toBe(200);
  const { avatar } = (await res.json()) as { avatar: string };
  expect(await avatarOf(cookie)).toBe(avatar);

  const served = await get(pathOf(avatar)); // no session
  expect(served.status).toBe(200);
  expect(served.headers.get("Content-Type")).toBe("image/jpeg");
  expect(served.headers.get("X-Content-Type-Options")).toBe("nosniff");
  const bytes = new Uint8Array(await served.arrayBuffer());
  expect(btoa(String.fromCharCode(...bytes))).toBe(jpeg());
});

it("keeps one picture per player, and none after an animal", async () => {
  const cookie = await signIn("Paul");
  await save(cookie);
  const first = await avatarOf(cookie);
  await save(cookie);
  const second = await avatarOf(cookie);
  expect(second).not.toBe(first);
  expect(await count(cookie)).toBe(1);
  expect((await get(pathOf(first))).status).toBe(404);

  await patch("/api/me", { nickname: "Paul" }, cookie);
  expect(await count(cookie)).toBe(1); // only an avatar takes its place
  expect((await patch("/api/me", { avatar: "cat-2" }, cookie)).status).toBe(
    200,
  );
  expect(await count(cookie)).toBe(0);
  expect((await get(pathOf(second))).status).toBe(404);
});

it("refuses what is not a small square JPEG", async () => {
  const cookie = await signIn("Pete");
  const before = await avatarOf(cookie);
  const refused = [
    null,
    "",
    "not base64!",
    "A", // no whole byte
    btoa("<svg xmlns='http://www.w3.org/2000/svg'/>"),
    jpeg(PICTURE_SIDE, 191),
    jpeg(65_535),
    jpeg(PICTURE_SIDE, PICTURE_SIDE, 12), // cut off in the frame
    // A marker without a length, taken for one: it would hide the real frame.
    btoa(`\xff\xd8\xff\xd0${atob(jpeg()).slice(4)}`),
    jpeg(PICTURE_SIDE, PICTURE_SIDE, PICTURE_MAX + 1),
    jpeg(PICTURE_SIDE, PICTURE_SIDE, PICTURE_MAX * 3),
  ];
  for (const data of refused) {
    expect((await save(cookie, data)).status).toBe(400);
  }
  expect(await avatarOf(cookie)).toBe(before);
  const most = jpeg(PICTURE_SIDE, PICTURE_SIDE, PICTURE_MAX);
  expect((await save(cookie, most)).status).toBe(200);
});

it("needs a session, and takes no picture's id from a player", async () => {
  expect((await save("")).status).toBe(401);
  const owner = await signIn("Petra");
  await save(owner);
  const other = await signIn("Percy");
  const avatar = await avatarOf(owner);
  expect((await patch("/api/me", { avatar }, other)).status).toBe(400);
  expect((await get("/api/pictures/nothing")).status).toBe(404);
});

it("lets only the admin list pictures and remove one", async () => {
  const ADMIN_PASSWORD = "test-only-password";
  const site = withEnv({
    ADMIN_PASSWORD,
    ADMIN_LOGINS: { limit: async () => ({ success: true }) },
  });
  const login = { password: ADMIN_PASSWORD };
  const res = await post("/api/admin/login", login, "", site);
  const admin = cookieOf(res, "bf_admin") ?? "";
  const cookie = await signIn("Pablo");
  await save(cookie);
  const avatar = await avatarOf(cookie);
  const path = `/api/admin/pictures/${pictureId(avatar)}`;

  expect((await get("/api/admin/pictures", cookie, site)).status).toBe(403);
  expect((await del(path, {}, cookie, site)).status).toBe(403);
  expect(await avatarOf(cookie)).toBe(avatar);

  const list = await get("/api/admin/pictures", admin, site);
  const { pictures } = (await list.json()) as { pictures: unknown[] };
  expect(pictures).toContainEqual({
    avatar,
    nickname: expect.any(String),
    at: expect.any(Number),
  });
  expect((await get(pathOf(avatar))).status).toBe(200); // kept from here on
  expect((await del(path, {}, admin, site)).status).toBe(200);
  expect((await get(pathOf(avatar))).status).toBe(404);
  expect(isAvatar(await avatarOf(cookie))).toBe(true);
  expect(await count(cookie)).toBe(0);
  expect((await del(path, {}, admin, site)).status).toBe(404);
});
