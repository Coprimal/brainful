import { env as testEnv } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vitest";
import {
  beforeSession,
  cookieOf,
  del,
  get,
  idOf,
  ORIGIN,
  post,
  signIn,
  withEnv,
} from "./helpers.ts";
import {
  begin,
  beginLink,
  GOOGLE_TOKEN,
  idToken,
  provider,
  reply,
} from "./oauth.ts";

const said = async (res: Response) => [res.status, await res.json()];
const OK = [200, { ok: true }];
const NOT_FOUND = [404, { error: "not-found" }];
const LAST_WAY = [409, { error: "last-way" }];

afterEach(() => {
  vi.unstubAllGlobals();
});

type Ways = { identities: string[]; passkeys: unknown[]; recent: boolean };
const waysOf = async (session: string) =>
  (await get("/api/ways", session)).json() as Promise<Ways>;

/** Every player and identity there is: what a refused callback leaves alone. */
const everybody = async () =>
  (
    await testEnv.DB.prepare(
      `SELECT id, '' AS account FROM players
       UNION ALL SELECT player_id, provider || provider_user_id
       FROM oauth_identities ORDER BY 1, 2`,
    ).all()
  ).results;

/** From now on Google says the user is `sub`. */
const google = (sub: string) =>
  provider({ [GOOGLE_TOKEN]: () => reply({ id_token: idToken({ sub }) }) });

/** Comes back from Google; the response, and where it leads. */
async function comeBack(
  state: string,
  cookie: string,
  query = "code=c",
  env?: Env,
) {
  const path = `/api/auth/google/callback?${query}&state=${state}`;
  const res = await get(path, cookie, env);
  expect(res.status).toBe(302);
  return { res, to: res.headers.get("Location")?.replace(ORIGIN, "") };
}

/** Links the Google account of this user to the player of the session. */
async function linkGoogle(session: string, sub: string) {
  google(sub);
  const { state, cookie } = await beginLink(session);
  const back = await comeBack(state, `${cookie}; ${session}`);
  expect(cookieOf(back.res, "bf_oauth")).toBe("bf_oauth=");
  return { ...back, session: cookieOf(back.res, "bf_session") };
}

/** Makes the sign-ins of the player's sessions so far 10 minutes old. */
const age = async (session: string) =>
  testEnv.DB.prepare("UPDATE sessions SET signed_in_at = ? WHERE player_id = ?")
    .bind(Date.now() - 10 * 60 * 1000, await idOf(session))
    .run();

it("links an account, then signs in with it as the same player", async () => {
  const session = await signIn("Ann");
  const id = await idOf(session);
  const { to, state, cookie } = await beginLink(session);
  expect(cookie).toMatch(
    new RegExp(`^bf_oauth=google\\.${state}\\.[\\w-]{43}\\.${id}$`),
  );
  expect(to.href).not.toContain(id);
  expect(to.searchParams.get("redirect_uri")).toBe(
    `${ORIGIN}/api/auth/google/callback`,
  );

  const linked = await linkGoogle(session, "google-user-ann");
  expect(linked).toMatchObject({ to: "/?link=ok", session: undefined });
  const own = await begin("google");
  const { res } = await comeBack(own.state, own.cookie);
  expect(await idOf(cookieOf(res, "bf_session") ?? "")).toBe(id);
});

it("lists the ways in, without who the player is at a provider", async () => {
  const session = await signIn("dev-name-bob");
  await linkGoogle(session, "google-user-bob");
  await testEnv.DB.prepare(
    `INSERT INTO passkeys (id, player_id, public_key, counter, name, created_at)
     VALUES ('bobs', ?, x'00', 0, 'Laptop', 5)`,
  )
    .bind(await idOf(session))
    .run();
  const res = await get("/api/ways", session);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  // All of it: neither user id is anywhere.
  expect(await res.json()).toEqual({
    identities: ["dev", "google"],
    passkeys: [{ id: "bobs", name: "Laptop", createdAt: 5 }],
    recent: true,
  });
  await age(session);
  const live = await get("/api/ways", session, withEnv());
  expect(await live.json()).toMatchObject({
    identities: ["google"],
    recent: false,
  });
});

it("signs in again with an account that is the player's already", async () => {
  const session = await signIn("Cat");
  await linkGoogle(session, "cat");
  await age(session);
  const before = await everybody();
  const again = await linkGoogle(session, "cat");
  expect(again.to).toBe("/?link=ok");
  expect(await waysOf(again.session ?? "")).toMatchObject({ recent: true });
  expect(await idOf(again.session ?? "")).toBeTruthy();
  expect((await get("/api/me", session)).status).toBe(401);
  expect(await everybody()).toEqual(before);
});

it("links nothing on an old session, whatever the cookie says", async () => {
  const session = await signIn("Dan");
  await age(session);
  // The player is signed in anew elsewhere: this session stays old.
  await signIn("Dan");
  const before = await everybody();
  // A sign-in's own cookie, with the player's id added to it by hand.
  google("dan");
  const { state, cookie } = await begin("google");
  const forged = `${cookie}.${await idOf(session)}; ${session}`;
  expect((await comeBack(state, forged)).to).toBe("/?link=again");
  expect((await linkGoogle(session, "dan")).to).toBe("/?link=again");
  expect(await everybody()).toEqual(before);
});

it("leaves another player's account, and a second one, alone", async () => {
  const eve = await signIn("Eve");
  const fay = await signIn("Fay");
  expect((await linkGoogle(eve, "eve")).to).toBe("/?link=ok");
  expect((await linkGoogle(fay, "fay")).to).toBe("/?link=ok");
  const before = await everybody();
  const taken = await linkGoogle(fay, "eve");
  expect(taken).toMatchObject({ to: "/?link=taken", session: undefined });
  const second = await linkGoogle(fay, "fay-2");
  expect(second).toMatchObject({ to: "/?link=failed", session: undefined });
  expect(await everybody()).toEqual(before);
});

it("makes no player from a link without its own player's session", async () => {
  const session = await signIn("Gil");
  const other = await signIn("Hal");
  const id = await idOf(session);
  const before = await everybody();
  const mock = google("gil");
  const { state, cookie } = await beginLink(session);
  const threeParts = cookie.slice(0, -id.length - 1);
  for (const sent of [
    cookie,
    `${cookie}; ${other}`,
    `${threeParts}.`,
    `${threeParts}.; ${session}`,
    `${threeParts}.x; ${session}`,
    `${cookie}.; ${session}`,
  ]) {
    const { res, to } = await comeBack(state, sent);
    expect(to).toBe("/?link=failed");
    expect(cookieOf(res, "bf_oauth")).toBe("bf_oauth=");
    expect(cookieOf(res, "bf_session")).toBeUndefined();
  }
  // Another link's answer: this one may still finish.
  const wrong = await comeBack("x", `${cookie}; ${session}`);
  expect(wrong.to).toBe("/?link=failed");
  expect(wrong.res.headers.getSetCookie()).toEqual([]);
  expect(mock).not.toHaveBeenCalled();
  expect(await everybody()).toEqual(before);
});

it("says nothing when the player says no at the provider", async () => {
  const session = await signIn("Ida");
  const { state, cookie } = await beginLink(session);
  const sent = `${cookie}; ${session}`;
  const { res, to } = await comeBack(state, sent, "error=access_denied");
  expect(to).toBe("/");
  expect(cookieOf(res, "bf_oauth")).toBe("bf_oauth=");
});

it("links nothing when the session or the player goes meanwhile", async () => {
  for (const [name, gone] of [
    ["Jan", "DELETE FROM sessions WHERE player_id = ?"],
    ["Joe", "DELETE FROM players WHERE id = ?"],
  ] as const) {
    const session = await signIn(name);
    const id = await idOf(session);
    const { state, cookie } = await beginLink(session);
    provider({
      [GOOGLE_TOKEN]: async () => {
        await testEnv.DB.prepare(gone).bind(id).run();
        return reply({ id_token: idToken({ sub: name }) });
      },
    });
    const { to } = await comeBack(state, `${cookie}; ${session}`);
    expect(to).toBe("/?link=failed");
    expect(await everybody()).not.toContainEqual({
      id,
      account: `google${name}`,
    });
  }
});

it("links once with two callbacks at once", async () => {
  const kim = await signIn("Kim");
  const leo = await signIn("Leo");
  // The code says which user it is.
  provider({
    [GOOGLE_TOKEN]: (init) => {
      const sub = new URLSearchParams(String(init?.body)).get("code");
      return reply({ id_token: idToken({ sub }) });
    },
  });
  const both = async (...tries: [session: string, sub: string][]) => {
    const backs = tries.map(async ([session, sub]) => {
      const { state, cookie } = await beginLink(session);
      const sent = `${cookie}; ${session}`;
      return (await comeBack(state, sent, `code=${sub}`)).to;
    });
    return (await Promise.all(backs)).sort();
  };
  // Two accounts for one player, then one account for two.
  expect(await both([kim, "kim-1"], [kim, "kim-2"])).toEqual([
    "/?link=failed",
    "/?link=ok",
  ]);
  const max = await signIn("Max");
  expect(await both([leo, "both"], [max, "both"])).toEqual([
    "/?link=ok",
    "/?link=taken",
  ]);
});

it("never links with a normal sign-in while signed in", async () => {
  const session = await signIn("Ned");
  const id = await idOf(session);
  google("ned");
  const { state, cookie } = await begin("google");
  const { res, to } = await comeBack(state, `${cookie}; ${session}`);
  expect(to).toBe("/?signedIn=1");
  expect(await idOf(cookieOf(res, "bf_session") ?? "")).not.toBe(id);
  expect(await waysOf(await signIn("Ned"))).toMatchObject({
    identities: ["dev"],
  });
});

it("links only a provider that is set up, for a player", async () => {
  const session = await signIn("Oda");
  const off = withEnv({ DEV_LOGIN: "1", GOOGLE_CLIENT_ID: "" });
  expect(await said(await post("/api/links/google", {}, session, off))).toEqual(
    NOT_FOUND,
  );
  for (const name of ["dev", "constructor"]) {
    const res = await post(`/api/links/${name}`, {}, session);
    expect(await said(res)).toEqual(NOT_FOUND);
  }
  expect((await post("/api/links/google")).status).toBe(401);
});

it("unlinks on a recent sign-in, and ends the other sessions", async () => {
  const session = await signIn("Pam");
  await linkGoogle(session, "pam");
  const otherTab = await signIn("Pam");
  const other = await signIn("Quin");
  const path = "/api/links/google";
  const unlink = async () => said(await del(path, {}, session));

  await age(session);
  expect(await unlink()).toEqual([403, { error: "sign-in-again" }]);
  expect((await waysOf(session)).identities).toEqual(["dev", "google"]);

  const recent = (await linkGoogle(session, "pam")).session ?? "";
  expect(await said(await del(path, {}, other))).toEqual(NOT_FOUND);
  // Where dev login is off, there is no such way.
  const dev = await del("/api/links/dev", {}, recent, withEnv());
  expect(await said(dev)).toEqual(NOT_FOUND);
  expect(await said(await del(path, {}, recent))).toEqual(OK);
  expect((await waysOf(recent)).identities).toEqual(["dev"]);
  const alive = [recent, otherTab, other].map((c) => get("/api/me", c));
  const statuses = (await Promise.all(alive)).map((r) => r.status);
  expect(statuses).toEqual([200, 401, 200]);
  expect(await said(await del(path, {}, recent))).toEqual(NOT_FOUND);
});

it("starts no session with an account that is unlinked meanwhile", async () => {
  const session = await signIn("Sam");
  for (const [start, failed] of [
    [() => begin("google"), "/?signIn=failed"],
    [() => beginLink(session), "/?link=failed"],
  ] as const) {
    await linkGoogle(session, "sam");
    const { state, cookie } = await start();
    const env = beforeSession(() => del("/api/links/google", {}, session));
    const sent = `${cookie}; ${session}`;
    const { res, to } = await comeBack(state, sent, "code=c", env);
    expect(to).toBe(failed);
    expect(cookieOf(res, "bf_session")).toBeUndefined();
    // Nothing took the place of this browser's session.
    expect((await waysOf(session)).identities).toEqual(["dev"]);
  }
});

it("never unlinks the last way in, also with two requests at once", async () => {
  const session = await signIn("Ray");
  await linkGoogle(session, "ray");
  const answers = await Promise.all(
    ["dev", "google"].map(async (name) =>
      said(await del(`/api/links/${name}`, {}, session)),
    ),
  );
  expect(answers.sort()).toEqual([OK, LAST_WAY]);
  const [left] = (await waysOf(session)).identities;
  expect(await said(await del(`/api/links/${left}`, {}, session))).toEqual(
    LAST_WAY,
  );
});
