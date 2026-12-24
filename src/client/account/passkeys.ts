import { useEffect, useState } from "preact/hooks";
import { api, isStatus } from "../api.ts";

// Passkeys in the browser: what the server asks for goes to the system's own
// prompt, the answer goes back as it is.

/** Whether this browser has all that is used here. */
export function canUsePasskeys(): boolean {
  // Typed as always there; browsers from before 2025 lack some or all of it.
  const native: Partial<typeof PublicKeyCredential> | undefined =
    window.PublicKeyCredential;
  return (
    typeof native?.parseCreationOptionsFromJSON === "function" &&
    typeof native.parseRequestOptionsFromJSON === "function" &&
    typeof native.prototype?.toJSON === "function"
  );
}

/** Aborted once the component is gone, and the system's prompt with it. */
export function useUntilGone(): AbortSignal {
  const [gone] = useState(() => new AbortController());
  useEffect(() => () => gone.abort(), []);
  return gone.signal;
}

/** The prompt's answer as JSON; null when the player closed it. */
async function answerOf(prompt: Promise<Credential | null>) {
  try {
    return ((await prompt) as PublicKeyCredential | null)?.toJSON() ?? null;
  } catch (e) {
    const closed =
      e instanceof DOMException &&
      (e.name === "NotAllowedError" || e.name === "AbortError");
    if (closed) return null;
    throw e;
  }
}

/** False when the player closed the prompt. */
export async function addPasskey(
  name: string,
  signal: AbortSignal,
): Promise<boolean> {
  const options = await api("POST", "/api/passkeys/options");
  const response = await answerOf(
    navigator.credentials.create({
      publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(
        options as PublicKeyCredentialCreationOptionsJSON,
      ),
      signal,
    }),
  );
  if (!response) return false;
  await api("POST", "/api/passkeys", { name, response });
  return true;
}

/**
 * False when the player closed the prompt. `again`: with one of the signed-in
 * player's own passkeys, to go on with something.
 */
export async function passkeySignIn(
  signal: AbortSignal,
  again = false,
): Promise<boolean> {
  const options = await api("POST", "/api/auth/passkey/options", { again });
  const response = await answerOf(
    navigator.credentials.get({
      publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(
        options as PublicKeyCredentialRequestOptionsJSON,
      ),
      signal,
    }),
  );
  if (!response) return false;
  await api("POST", "/api/auth/passkey", response);
  return true;
}

/** The message for a passkey that did not sign in (SignIn.tsx has them). */
export const passkeyError = (e: unknown): string =>
  isStatus(e, 404)
    ? "signIn.unknownPasskey"
    : isStatus(e, 429)
      ? "signIn.tooMany"
      : "common.failed";

/** This browser already has a passkey of this account. */
export const isAddedAlready = (e: unknown): boolean =>
  e instanceof DOMException && e.name === "InvalidStateError";

/** Lets the device forget a passkey that is gone here, where it can. */
export function forgetPasskey(credentialId: string): void {
  const native: Partial<typeof PublicKeyCredential> | undefined =
    window.PublicKeyCredential;
  native
    ?.signalUnknownCredential?.({ rpId: location.hostname, credentialId })
    .catch(() => {});
}

/** What a new passkey is called until the player renames it. */
export function deviceName(): string {
  const [name] =
    /iPhone|iPad|Android|Windows|Mac/.exec(navigator.userAgent) ?? [];
  // An iPad says that it is a Mac, which has no touch screen.
  if (name === "Mac" && navigator.maxTouchPoints > 1) return "iPad";
  return name ?? "Passkey";
}
