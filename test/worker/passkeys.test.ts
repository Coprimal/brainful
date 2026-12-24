import { env as testEnv } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vitest";
import { authenticator } from "./authenticator.ts";
import {
  beforeSession,
  call,
  cookieOf,
  del,
  get,
  idOf,
  JSON_HEADERS,
  patch,
  post,
  signIn,
  withEnv,
} from "./helpers.ts";

type Device = Awaited<ReturnType<typeof authenticator>>;
type Over = Parameters<Device["get"]>[1];
type Options = Parameters<Device["create"]>[0] & Parameters<Device["get"]>[0];

const ADD = "/api/passkeys";
const SIGN_IN = "/api/auth/passkey";

const said = async (res: Response) => [res.status, await res.json()];
const OK = [200, { ok: true }];
const REFUSED = [400, { error: "bad-request" }];
const NOT_FOUND = [404, { error: "not-found" }];
const SIGN_IN_AGAIN = [403, { error: "sign-in-again" }];

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The options for adding a passkey or signing in with one. */
async function ask(path: string, cookie = "", body = {}): Promise<Options> {
  const res = await post(`${path}/options`, body, cookie);
  expect(res.status).toBe(200);
  return res.json();
}

const sendNew = async (
  cookie: string,
  device: Device,
  options: Options,
  over?: Over,
) => post(ADD, { response: await device.create(options, over) }, cookie);
const sendSignIn = async (device: Device, options: Options, over?: Over) =>
  post(SIGN_IN, await device.get(options, over));

/** A player with one passkey, just signed in. */
async function owner(name: string) {
  const cookie = await signIn(name);
  const device = await authenticator();
  const res = await sendNew(cookie, device, await ask(ADD, cookie));
  expect(await said(res)).toEqual(OK);
  const id = await idOf(cookie);
  const [passkey] = await passkeysOf(id);
  return { cookie, device, id, path: `${ADD}/${passkey?.id}` };
}

const passkeysOf = async (playerId: string) =>
  (
    await testEnv.DB.prepare(
      "SELECT id, name, counter FROM passkeys WHERE player_id = ?",
    )
      .bind(playerId)
      .all<{ id: string; name: string; counter: number }>()
  ).results;

it("adds a passkey, then signs in with it as the same player", async () => {
  const { cookie, device, id, path } = await owner("Ann");
  expect(await ask(ADD, cookie)).toMatchObject({
    rp: { id: "localhost" },
    attestation: "none",
    excludeCredentials: [
      { id: path.split("/").at(-1), transports: ["internal"] },
    ],
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
  });
  for (const counter of [1, 2]) {
    const options = await ask(SIGN_IN);
    expect(options).toMatchObject({ userVerification: "required" });
    expect(options).not.toHaveProperty("allowCredentials");
    const res = await sendSignIn(device, options);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await idOf(cookieOf(res, "bf_session") ?? "")).toBe(id);
    expect(await passkeysOf(id)).toMatchObject([{ name: "Passkey", counter }]);
  }
  // A copy of the passkey would be behind.
  const copy = await sendSignIn(device, await ask(SIGN_IN), { counter: 2 });
  expect(await said(copy)).toEqual(REFUSED);
});

it("takes a challenge once, and not after 5 minutes", async () => {
  const { cookie, device } = await owner("Bob");
  const adding = await ask(ADD, cookie);
  const signingIn = await ask(SIGN_IN);
  // Another device and a higher counter: only the challenge is wrong.
  const both = async () => [
    await said(await sendNew(cookie, await authenticator(), adding)),
    await said(await sendSignIn(device, signingIn)),
  ];
  expect(await both()).toEqual([OK, OK]);
  expect(await both()).toEqual([REFUSED, REFUSED]);

  const late = await ask(SIGN_IN);
  await testEnv.DB.prepare(
    "UPDATE passkey_challenges SET expires_at = expires_at - 300000",
  ).run();
  expect(await said(await sendSignIn(device, late))).toEqual(REFUSED);
});

it("adds nothing with a sign-in's or another player's challenge", async () => {
  const { cookie, device, id } = await owner("Cat");
  const other = await signIn("Dan");
  const fresh = await authenticator();
  const adding = await ask(ADD, cookie);
  for (const { challenge } of [
    await ask(SIGN_IN),
    await ask(SIGN_IN, cookie, { again: true }),
    await ask(ADD, other),
  ]) {
    const res = await sendNew(cookie, fresh, { ...adding, challenge });
    expect(await said(res)).toEqual(REFUSED);
  }
  expect(await passkeysOf(id)).toHaveLength(1);
  // Nor does one for adding sign in.
  const { challenge } = adding;
  const res = await sendSignIn(device, { ...(await ask(SIGN_IN)), challenge });
  expect(await said(res)).toEqual(REFUSED);
});

it("refuses an answer without user verification or for another site", async () => {
  const { cookie, device, id } = await owner("Eve");
  const elsewhere = [
    { origin: "http://localhost:5174" },
    { rpID: "evil.example" },
  ];
  const fresh = await authenticator();
  const adding = async (over?: Over) =>
    said(await sendNew(cookie, fresh, await ask(ADD, cookie), over));
  for (const over of [{ flags: 0x41 }, ...elsewhere]) {
    expect(await adding(over)).toEqual(REFUSED);
  }
  expect(await passkeysOf(id)).toHaveLength(1);
  expect(await adding()).toEqual(OK);

  const signingIn = async (over?: Over) =>
    said(await sendSignIn(device, await ask(SIGN_IN), over));
  for (const over of [{ flags: 0x01 }, ...elsewhere]) {
    expect(await signingIn(over)).toEqual(REFUSED);
  }
  expect(await signingIn()).toEqual(OK);
});

it("refuses a passkey whose device shows a certificate", async () => {
  const { cookie, id } = await owner("Pat");
  const options = await ask(ADD, cookie);
  const fetched = vi.fn();
  vi.stubGlobal("fetch", fetched);
  const over = { certified: true };
  const res = await sendNew(cookie, await authenticator(), options, over);
  expect(await said(res)).toEqual(REFUSED);
  expect(fetched).not.toHaveBeenCalled();
  expect(await passkeysOf(id)).toHaveLength(1);
});

it("adds nothing when the session ends while the body comes in", async () => {
  const { cookie, id } = await owner("Quy");
  const device = await authenticator();
  const response = await device.create(await ask(ADD, cookie));
  const body = new ReadableStream(
    {
      async pull(controller) {
        await testEnv.DB.prepare("DELETE FROM sessions WHERE player_id = ?")
          .bind(id)
          .run();
        controller.enqueue(
          new TextEncoder().encode(JSON.stringify({ response })),
        );
        controller.close();
      },
    },
    // Not before it is read, which is after the session was looked up.
    { highWaterMark: 0 },
  );
  const headers = { ...JSON_HEADERS, Cookie: cookie };
  const res = await call(ADD, { method: "POST", headers, body });
  expect(await said(res)).toEqual(REFUSED);
  expect(await passkeysOf(id)).toHaveLength(1);
});

it("starts no session with a passkey that is removed meanwhile", async () => {
  const { cookie, device, id, path } = await owner("Rob");
  const response = await device.get(await ask(SIGN_IN));
  const env = beforeSession(async () => del(path, {}, cookie));
  const res = await post(SIGN_IN, response, "", env);
  expect(await said(res)).toEqual(REFUSED);
  expect(res.headers.getSetCookie()).toEqual([]);
  expect(await passkeysOf(id)).toEqual([]);
  const { results } = await testEnv.DB.prepare(
    "SELECT 1 FROM sessions WHERE player_id = ?",
  )
    .bind(id)
    .all();
  expect(results).toHaveLength(1); // the owner's own
});

it("refuses a signature by another key, and what is no answer at all", async () => {
  const { device } = await owner("Fay");
  const options = await ask(SIGN_IN);
  const { id, rawId } = await device.get(options);
  const forged = await (await authenticator()).get(options);
  const res = await post(SIGN_IN, { ...forged, id, rawId });
  expect(await said(res)).toEqual(REFUSED);

  for (const change of [
    { clientDataJSON: "bnVsbA" }, // null
    { authenticatorData: "AAAA" },
    { signature: "" },
  ]) {
    const { response, ...rest } = await device.get(await ask(SIGN_IN));
    const broken = { ...rest, response: { ...response, ...change } };
    expect(await said(await post(SIGN_IN, broken))).toEqual(REFUSED);
  }
});

it("neither adds nor removes on an old session, until signed in again", async () => {
  const { cookie, device, id, path } = await owner("Gil");
  const options = await ask(ADD, cookie);
  const fresh = await authenticator();
  await testEnv.DB.prepare(
    "UPDATE sessions SET signed_in_at = ? WHERE player_id = ?",
  )
    .bind(Date.now() - 10 * 60 * 1000, id)
    .run();
  for (const res of [
    await post(`${ADD}/options`, {}, cookie),
    await sendNew(cookie, fresh, options),
    await del(path, {}, cookie),
  ]) {
    expect(await said(res)).toEqual(SIGN_IN_AGAIN);
  }
  expect(await passkeysOf(id)).toHaveLength(1);

  const again = await ask(SIGN_IN, cookie, { again: true });
  const recent = cookieOf(await sendSignIn(device, again), "bf_session") ?? "";
  expect(await said(await sendNew(recent, fresh, options))).toEqual(OK);
});

it("signs in again only the player who is signed in", async () => {
  const hal = await owner("Hal");
  const ida = await owner("Ida");
  const again = await ask(SIGN_IN, hal.cookie, { again: true });
  expect(again).toMatchObject({
    allowCredentials: [{ id: hal.path.split("/").at(-1) }],
  });
  expect(await said(await sendSignIn(ida.device, again))).toEqual(REFUSED);
  const guest = await post(`${SIGN_IN}/options`, { again: true });
  expect(await said(guest)).toEqual([401, { error: "no-session" }]);
});

it("keeps 10 passkeys at most", async () => {
  const { cookie, id } = await owner("Jan");
  await testEnv.DB.prepare(
    `INSERT INTO passkeys (id, player_id, public_key, counter, name, created_at)
     SELECT 'filler-' || value, ?, x'00', 0, 'Filler', 0
     FROM json_each('[1,2,3,4,5,6,7,8]')`,
  )
    .bind(id)
    .run();
  const options = [await ask(ADD, cookie), await ask(ADD, cookie)];
  const answers = await Promise.all(
    options.map(async (o) =>
      said(await sendNew(cookie, await authenticator(), o)),
    ),
  );
  const FULL = [409, { error: "full" }];
  expect(answers.sort()).toEqual([OK, FULL]);
  expect(await passkeysOf(id)).toHaveLength(10);
  expect(await said(await post(`${ADD}/options`, {}, cookie))).toEqual(FULL);
});

it("knows a passkey for one player only, or not at all", async () => {
  const { device, id } = await owner("Kim");
  const other = await signIn("Leo");
  const res = await sendNew(other, device, await ask(ADD, other));
  expect(await said(res)).toEqual(REFUSED);
  expect(await passkeysOf(id)).toHaveLength(1);

  const stranger = await sendSignIn(await authenticator(), await ask(SIGN_IN));
  expect(await said(stranger)).toEqual([404, { error: "unknown-passkey" }]);
});

it("renames and removes only the player's own passkey", async () => {
  const { cookie, id, path } = await owner("Mia");
  const otherTab = await signIn("Mia");
  const other = await signIn("Ned");
  const name = { name: " Laptop " };
  expect(await said(await patch(path, name, other))).toEqual(NOT_FOUND);
  expect(await said(await del(path, {}, other))).toEqual(NOT_FOUND);
  for (const bad of ["", "a".repeat(41), "a\u202eb"]) {
    expect((await patch(path, { name: bad }, cookie)).status).toBe(400);
  }
  expect(await said(await patch(path, name, cookie))).toEqual(OK);
  expect(await passkeysOf(id)).toMatchObject([{ name: "Laptop" }]);

  expect((await get("/api/me", otherTab)).status).toBe(200);
  const open = await ask(ADD, otherTab);
  expect(await said(await del(path, {}, cookie))).toEqual(OK);
  const late = await sendNew(cookie, await authenticator(), open);
  expect(await said(late)).toEqual(REFUSED);
  expect(await passkeysOf(id)).toEqual([]);
  // The player's other sessions end, this one and other players' go on.
  const alive = [cookie, otherTab, other].map((c) => get("/api/me", c));
  const statuses = (await Promise.all(alive)).map((r) => r.status);
  expect(statuses).toEqual([200, 401, 200]);
  expect(await said(await del(path, {}, cookie))).toEqual(NOT_FOUND);
});

it("never removes the last way in, also with two requests at once", async () => {
  const { cookie, id } = await owner("Oda");
  await sendNew(cookie, await authenticator(), await ask(ADD, cookie));
  await testEnv.DB.prepare("DELETE FROM oauth_identities WHERE player_id = ?")
    .bind(id)
    .run();
  const answers = await Promise.all(
    (await passkeysOf(id)).map(async (p) =>
      said(await del(`${ADD}/${p.id}`, {}, cookie)),
    ),
  );
  expect(answers.sort()).toEqual([OK, [409, { error: "last-way" }]]);
  expect(await passkeysOf(id)).toHaveLength(1);
});

it("limits the sign-ins of an address", async () => {
  const env = withEnv({
    SIGN_INS: { limit: async () => ({ success: false }) },
  });
  for (const path of [SIGN_IN, `${SIGN_IN}/options`]) {
    const res = await post(path, {}, "", env);
    expect(await said(res)).toEqual([429, { error: "too-many" }]);
  }
});
