import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { ORIGIN } from "./helpers.ts";

// A browser and its passkey in software: answers the options of
// navigator.credentials.create() and .get() as their toJSON() would. Written
// by hand, not with the library's helpers: it is what checks the library.

/** What a test may get wrong on purpose. */
type Over = {
  origin?: string;
  rpID?: string;
  /** Without user verification: 0x41 when adding, 0x01 when signing in. */
  flags?: number;
  counter?: number;
  /** Vouches for the device with a certificate, as "packed" with x5c. */
  certified?: boolean;
};

const ES256 = { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" };

const utf8 = (text: string) => new TextEncoder().encode(text);
const sha256 = async (bytes: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

// A self-signed certificate the library takes as an authenticator's: P-256,
// for 100 years. Its own signature is wrong once it has another key.
const CERTIFICATE = [
  "MIIB0TCCAXegAwIBAgIUOVb45KSXojZOck1lemM/bavT1ZIwCgYIKoZIzj0EAwIwTzELMAkG",
  "A1UEBhMCVVMxDTALBgNVBAoMBFRlc3QxIjAgBgNVBAsMGUF1dGhlbnRpY2F0b3IgQXR0ZXN0",
  "YXRpb24xDTALBgNVBAMMBFRlc3QwIBcNMjYxMjI0MDA1MDEyWhgPMjEyNjExMzAwMDUwMTJa",
  "ME8xCzAJBgNVBAYTAlVTMQ0wCwYDVQQKDARUZXN0MSIwIAYDVQQLDBlBdXRoZW50aWNhdG9y",
  "IEF0dGVzdGF0aW9uMQ0wCwYDVQQDDARUZXN0MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE",
  "vWKQcE2rb/mdbQeb7xbmeogu5KLnrRpAhyXz5tgWhcpQkGDP7POpbizR7gFa4HpGlLrfn2Bu",
  "25vnmq4HzJ86yaMvMC0wDAYDVR0TAQH/BAIwADAdBgNVHQ4EFgQUJ3C5aEPXaacx64gXb341",
  "jt6Uf18wCgYIKoZIzj0EAwIDSAAwRQIgPz9zqQZXzyIun9UtoW4dDWyNV2o2OBzYnXwB1Nrl",
  "5wkCIQDQf5oVyfU9zzN/r5YUZEMV9AWdoIDy+qoerWcT+wQPCA==",
].join("");
const CERTIFICATE_KEY = 269; // where its key starts, as 0x04, x, y

/** One half of a raw signature as a DER integer: shortest form, positive. */
function derInteger(half: Uint8Array): number[] {
  const bytes = [...half.slice(half.findIndex((b) => b !== 0))];
  if ((bytes[0] ?? 0) >= 0x80) bytes.unshift(0);
  return [0x02, bytes.length, ...bytes];
}

/** WebCrypto signs as r|s, authenticators as a DER sequence of the two. */
function der(raw: Uint8Array): Uint8Array {
  const body = [
    ...derInteger(raw.slice(0, 32)),
    ...derInteger(raw.slice(32, 64)),
  ];
  return Uint8Array.of(0x30, body.length, ...body);
}

/** A new authenticator with one passkey. */
export async function authenticator() {
  const { publicKey, privateKey } = (await crypto.subtle.generateKey(
    ES256,
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const exported = async (format: "raw" | "spki") =>
    new Uint8Array(
      (await crypto.subtle.exportKey(format, publicKey)) as ArrayBuffer,
    );
  const point = await exported("raw"); // 0x04, x, y
  const spki = await exported("spki");
  const rawId = crypto.getRandomValues(new Uint8Array(32));
  const id = base64url(rawId);
  let userHandle = "";
  let count = 0;

  const clientData = (type: string, challenge: string, over: Over) =>
    utf8(
      JSON.stringify({
        type,
        challenge,
        origin: over.origin ?? ORIGIN,
        crossOrigin: false,
      }),
    );

  /** What an authenticator signs: its data, then the client data's hash. */
  const sign = async (
    data: Uint8Array<ArrayBuffer>,
    client: Uint8Array<ArrayBuffer>,
  ) =>
    der(
      new Uint8Array(
        await crypto.subtle.sign(
          ES256,
          privateKey,
          Uint8Array.of(...data, ...(await sha256(client))),
        ),
      ),
    );

  /** CBOR: "packed", { alg: -7, sig, x5c: [a certificate of this key] } */
  const packed = (signature: Uint8Array) => {
    const certificate = Uint8Array.from(atob(CERTIFICATE), (c) =>
      c.charCodeAt(0),
    );
    certificate.set(point, CERTIFICATE_KEY);
    const { length } = certificate;
    return [
      ...[0x66, ...utf8("packed"), 0x67, ...utf8("attStmt"), 0xa3],
      ...[0x63, ...utf8("alg"), 0x26],
      ...[0x63, ...utf8("sig"), 0x58, signature.length, ...signature],
      ...[0x63, ...utf8("x5c"), 0x81],
      ...[0x59, length >> 8, length & 0xff, ...certificate],
    ];
  };

  /** Hash of the rpID, flags, counter (4 bytes), then the new passkey. */
  const authData = async (
    rpID: string,
    flags: number,
    counter: number,
    passkey: number[] = [],
  ) => {
    const count4 = new Uint8Array(4);
    new DataView(count4.buffer).setUint32(0, counter);
    return Uint8Array.of(
      ...(await sha256(utf8(rpID))),
      flags,
      ...count4,
      ...passkey,
    );
  };

  const credential = {
    id,
    rawId: id,
    type: "public-key",
    authenticatorAttachment: "platform",
    clientExtensionResults: {},
  } as const;

  return {
    /** The answer to the options for adding a passkey. */
    async create(
      options: { challenge: string; rp: { id?: string }; user: { id: string } },
      over: Over = {},
    ): Promise<RegistrationResponseJSON> {
      userHandle = options.user.id;
      count = over.counter ?? 0;
      const data = await authData(
        over.rpID ?? options.rp.id ?? "",
        over.flags ?? 0x45, // present, verified, with a passkey
        count,
        [
          ...new Uint8Array(16), // AAGUID: unknown maker
          0,
          rawId.length,
          ...rawId,
          // COSE key in CBOR: { 1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256),
          // -2: x, -3: y }
          ...[0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01],
          ...[0x21, 0x58, 32, ...point.slice(1, 33)],
          ...[0x22, 0x58, 32, ...point.slice(33)],
        ],
      );
      const client = clientData("webauthn.create", options.challenge, over);
      // CBOR: { fmt: "none", attStmt: {}, authData }
      const attestation = Uint8Array.of(
        0xa3,
        ...[0x63, ...utf8("fmt")],
        ...(over.certified
          ? packed(await sign(data, client))
          : [0x64, ...utf8("none"), 0x67, ...utf8("attStmt"), 0xa0]),
        ...[0x68, ...utf8("authData"), 0x58, data.length, ...data],
      );
      return {
        ...credential,
        response: {
          clientDataJSON: base64url(client),
          attestationObject: base64url(attestation),
          authenticatorData: base64url(data),
          transports: ["internal"],
          publicKey: base64url(spki),
          publicKeyAlgorithm: -7,
        },
      };
    },

    /** The answer to the options for signing in; counts up by itself. */
    async get(
      options: { challenge: string; rpId?: string },
      over: Over = {},
    ): Promise<AuthenticationResponseJSON> {
      count = over.counter ?? count + 1;
      const data = await authData(
        over.rpID ?? options.rpId ?? "",
        over.flags ?? 0x05, // present, verified
        count,
      );
      const client = clientData("webauthn.get", options.challenge, over);
      return {
        ...credential,
        response: {
          clientDataJSON: base64url(client),
          authenticatorData: base64url(data),
          signature: base64url(await sign(data, client)),
          userHandle,
        },
      };
    },
  };
}
