import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type WebAuthnCredential,
} from "@simplewebauthn/server";
import {
  decodeAttestationObject,
  decodeClientDataJSON,
  isoBase64URL,
} from "@simplewebauthn/server/helpers";
import { z } from "zod";
import { cleanText } from "../core/nickname.ts";
import { json, NO_STORE, parseBody } from "./api.ts";
import type { Call } from "./play.ts";
import {
  isRecent,
  RECENT_MS,
  sessionHash,
  sessionPlayer,
  startSession,
} from "./session.ts";
import { answer, refuse, removeWay } from "./ways.ts";

// Passkeys: added to an account there already is, then a way to sign in to it.
// The library checks the answers; it throws on most of what it refuses, and
// its messages quote the answer, so they are neither sent nor logged.

const MAX_PASSKEYS = 10;
const NAME_MAX = 40; // code points
const CHALLENGE_MS = 5 * 60 * 1000;
// ES256, RS256 and EdDSA.
const ALGORITHMS = [-7, -257, -8];
// 16 to 1023 bytes in base64url, as WebAuthn has it.
const PASSKEY_ID = /^[A-Za-z0-9_-]{22,1364}$/;
const TRANSPORTS = [
  "ble",
  "cable",
  "hybrid",
  "internal",
  "nfc",
  "smart-card",
  "usb",
];

const badRequest = () => refuse("bad-request", 400);
const notFound = () => refuse("not-found", 404);
const signInAgain = () => refuse("sign-in-again", 403);

// Never the request's own host: a passkey belongs to this one.
const rpID = (env: Env) => new URL(env.APP_ORIGIN).hostname;
const expected = (env: Env, challenge: string) => ({
  expectedChallenge: challenge,
  expectedOrigin: env.APP_ORIGIN,
  expectedRPID: rpID(env),
  requireUserVerification: true,
});

type Purpose = "add" | "sign-in";

/** Stores a challenge for a while, for one player or (null) for anybody. */
async function keepChallenge(
  env: Env,
  challenge: string,
  purpose: Purpose,
  playerId: string | null,
) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM passkey_challenges WHERE expires_at <= ?").bind(
      now,
    ),
    env.DB.prepare(
      `INSERT INTO passkey_challenges (challenge, purpose, player_id, expires_at)
       VALUES (?, ?, ?, ?)`,
    ).bind(challenge, purpose, playerId, now + CHALLENGE_MS),
  ]);
}

/** The challenge a browser's answer names, or null. */
function challengeIn(clientDataJSON: string): string | null {
  try {
    const { challenge } = decodeClientDataJSON(clientDataJSON);
    return typeof challenge === "string" ? challenge : null;
  } catch {
    return null;
  }
}

/**
 * The stored challenge an answer is for, and whose it is; null when there is
 * none. Deleted before anything is checked, so it works once.
 */
async function takeChallenge(
  env: Env,
  purpose: Purpose,
  clientDataJSON: string,
) {
  const challenge = challengeIn(clientDataJSON);
  if (!challenge) return null;
  return env.DB.prepare(
    `DELETE FROM passkey_challenges
     WHERE challenge = ? AND purpose = ? AND expires_at > ?
     RETURNING challenge, player_id`,
  )
    .bind(challenge, purpose, Date.now())
    .first<{ challenge: string; player_id: string | null }>();
}

const passkeysOf = async (env: Env, playerId: string) =>
  (
    await env.DB.prepare(
      "SELECT id, transports FROM passkeys WHERE player_id = ?",
    )
      .bind(playerId)
      .all<{ id: string; transports: string }>()
  ).results.map(({ id, transports }) => ({
    id,
    transports: JSON.parse(transports) as string[],
  }));

/** `POST /api/passkeys/options`: what the browser makes a passkey from. */
export async function passkeyOptions({ env, player }: Call) {
  if (!isRecent(player)) return signInAgain();
  const present = await passkeysOf(env, player.id);
  // Asked here too, or the device would keep a passkey that opens nothing.
  if (present.length >= MAX_PASSKEYS) return refuse("full", 409);
  const options = await generateRegistrationOptions({
    rpName: "Brainful",
    rpID: rpID(env),
    // Always the same, so a device keeps one passkey per account.
    userID: new TextEncoder().encode(player.id),
    userName: player.nickname,
    attestationType: "none",
    excludeCredentials: present,
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
    supportedAlgorithmIDs: ALGORITHMS,
  });
  await keepChallenge(env, options.challenge, "add", player.id);
  return answer(options);
}

// What navigator.credentials gives as JSON, without the parts nobody reads.
const credential = {
  id: z.string().regex(PASSKEY_ID),
  rawId: z.string(),
  type: z.literal("public-key"),
};
const Name = z
  .string()
  .transform((name) => cleanText(name, NAME_MAX))
  .refine((name) => name !== null);
const Add = z.object({
  name: Name.default("Passkey"),
  response: z.object({
    ...credential,
    response: z.object({
      clientDataJSON: z.string(),
      attestationObject: z.string(),
      // A browser may know newer ones: left out, not refused.
      transports: z
        .array(z.string())
        .default([])
        .transform((said) => TRANSPORTS.filter((t) => said.includes(t))),
    }),
  }),
});

/**
 * Whether the answer vouches for the device with certificates. None was asked
 * for, and the library would fetch the addresses such a certificate names.
 */
function hasCertificates(attestationObject: string): boolean {
  const object = decodeAttestationObject(
    isoBase64URL.toBuffer(attestationObject),
  );
  const fmt = object.get("fmt");
  // "packed" without x5c is signed by the passkey itself.
  return !(
    fmt === "none" ||
    (fmt === "packed" && !object.get("attStmt").get("x5c"))
  );
}

/** The new passkey in the answer, or null when it is refused. */
async function newPasskey(
  env: Env,
  challenge: string,
  response: Omit<RegistrationResponseJSON, "clientExtensionResults">,
): Promise<WebAuthnCredential | null> {
  try {
    if (hasCertificates(response.response.attestationObject)) return null;
    const { registrationInfo } = await verifyRegistrationResponse({
      ...expected(env, challenge),
      response: { ...response, clientExtensionResults: {} },
      supportedAlgorithmIDs: ALGORITHMS,
    });
    const passkey = registrationInfo?.credential;
    return passkey && PASSKEY_ID.test(passkey.id) ? passkey : null;
  } catch {
    return null;
  }
}

/** `POST /api/passkeys` `{ response, name? }` → `{ ok: true }` */
export async function addPasskey({ request, env, player }: Call) {
  if (!isRecent(player)) return signInAgain();
  const body = await parseBody(request, Add);
  if (!body) return badRequest();
  const { response, name } = body;
  const taken = await takeChallenge(
    env,
    "add",
    response.response.clientDataJSON,
  );
  if (taken?.player_id !== player.id) return badRequest();
  const passkey = await newPasskey(env, taken.challenge, response);
  if (!passkey) return badRequest();
  const now = Date.now();
  // The conditions are part of the insert: two requests cannot both pass the
  // limit, and while the body came in, this session may have ended or the
  // player been deleted. An id that is stored already, by anybody, stays as it
  // is.
  const [added, count] = await env.DB.batch<{ n: number }>([
    env.DB.prepare(
      `INSERT OR IGNORE INTO passkeys
       (id, player_id, public_key, counter, name, created_at, transports)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?10
       WHERE EXISTS (SELECT 1 FROM players WHERE id = ?2)
         AND EXISTS (SELECT 1 FROM sessions
           WHERE id_hash = ?8 AND player_id = ?2
             AND expires_at > ?6 AND signed_in_at > ?9)
         AND (SELECT count(*) FROM passkeys WHERE player_id = ?2) < ?7`,
    ).bind(
      passkey.id,
      player.id,
      passkey.publicKey,
      passkey.counter,
      name,
      now,
      MAX_PASSKEYS,
      (await sessionHash(request, env)) ?? "",
      now - RECENT_MS,
      JSON.stringify(response.response.transports),
    ),
    env.DB.prepare(
      "SELECT count(*) AS n FROM passkeys WHERE player_id = ?",
    ).bind(player.id),
  ]);
  if (added?.meta.changes === 1) return answer({ ok: true });
  const full = (count?.results[0]?.n ?? 0) >= MAX_PASSKEYS;
  return full ? refuse("full", 409) : badRequest();
}

const Rename = z.object({ name: Name });

/** `PATCH /api/passkeys/:id` `{ name }` */
export async function renamePasskey({ request, env, player, id }: Call) {
  if (!PASSKEY_ID.test(id)) return notFound();
  const body = await parseBody(request, Rename);
  if (!body) return badRequest();
  const { meta } = await env.DB.prepare(
    "UPDATE passkeys SET name = ? WHERE id = ? AND player_id = ?",
  )
    .bind(body.name, id, player.id)
    .run();
  return meta.changes === 1 ? answer({ ok: true }) : notFound();
}

/** `DELETE /api/passkeys/:id` */
export const removePasskey = (call: Call) =>
  PASSKEY_ID.test(call.id) ? removeWay(call, "passkeys") : notFound();

const Ask = z.object({ again: z.boolean().optional() });

/**
 * `POST /api/auth/passkey/options` `{ again? }`: what a passkey signs in with.
 * `again`: only the passkeys of the player who is signed in, to go on with
 * something that needs a recent sign-in.
 */
export async function signInOptions(request: Request, env: Env) {
  const body = await parseBody(request, Ask);
  if (!body) return badRequest();
  const player = body.again ? await sessionPlayer(request, env) : null;
  if (body.again && !player) return refuse("no-session", 401);
  const options = await generateAuthenticationOptions({
    rpID: rpID(env),
    userVerification: "required",
    allowCredentials: player ? await passkeysOf(env, player.id) : undefined,
  });
  await keepChallenge(env, options.challenge, "sign-in", player?.id ?? null);
  return answer(options);
}

const SignIn = z.object({
  ...credential,
  response: z.object({
    clientDataJSON: z.string(),
    authenticatorData: z.string(),
    signature: z.string(),
  }),
});

/** `POST /api/auth/passkey`, the browser's answer → `{ ok: true }` */
export async function passkeySignIn(request: Request, env: Env) {
  const response = await parseBody(request, SignIn);
  if (!response) return badRequest();
  const taken = await takeChallenge(
    env,
    "sign-in",
    response.response.clientDataJSON,
  );
  if (!taken) return badRequest();
  const { id } = response;
  const passkey = await env.DB.prepare(
    "SELECT player_id, public_key, counter FROM passkeys WHERE id = ?",
  )
    .bind(id)
    .first<{ player_id: string; public_key: number[]; counter: number }>();
  if (!passkey) return refuse("unknown-passkey", 404);
  const { player_id, public_key, counter } = passkey;
  if (taken.player_id && taken.player_id !== player_id) return badRequest();

  const checked = await verifyAuthenticationResponse({
    ...expected(env, taken.challenge),
    response: { ...response, clientExtensionResults: {} },
    credential: { id, publicKey: new Uint8Array(public_key), counter },
  }).catch(() => null);
  if (!checked?.verified) return badRequest();
  // The counter only goes up, 0 being a passkey that does not count. Nothing
  // changed: it was used or removed since it was read.
  const { meta } = await env.DB.prepare(
    `UPDATE passkeys SET counter = ?2
     WHERE id = ?1 AND (counter < ?2 OR counter = 0)`,
  )
    .bind(id, checked.authenticationInfo.newCounter)
    .run();
  if (meta.changes !== 1) return badRequest();
  const session = await startSession(request, env, player_id, { passkey: id });
  if (!session) return badRequest();
  return json({ ok: true }, 200, { ...NO_STORE, "Set-Cookie": session });
}
