import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";

// Web Push (RFC 8030) with VAPID (RFC 8292) and aes128gcm payload encryption (RFC 8291), using only
// Node's built-in crypto: no push library needed. Server only.

export type PushDevice = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string; tag?: string };
export type PushResult = { ok: boolean; status: number; gone: boolean };

const b64u = (b: Buffer) => b.toString("base64url");
const fromB64u = (s: string) => Buffer.from(s, "base64url");

export function vapidConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

// A fresh VAPID key pair (the admin page shows one so it can be pasted into Vercel).
export function generateVapidKeys() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(ecdh.getPrivateKey()) };
}

// A VAPID private key (32 bytes, base64url) plus its public key as a signing key object.
function vapidKey() {
  const pub = fromB64u(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!);
  const d = fromB64u(process.env.VAPID_PRIVATE_KEY!);
  return createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: "jwk",
  });
}

function vapidHeader(endpoint: string) {
  const subject = process.env.VAPID_SUBJECT || "https://motorlads.vercel.app";
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject };
  const unsigned = `${b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })))}.${b64u(Buffer.from(JSON.stringify(claims)))}`;
  const signature = sign("sha256", Buffer.from(unsigned), { key: vapidKey(), dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${b64u(signature)}, k=${process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY}`;
}

const hkdf = (ikm: Buffer, salt: Buffer, info: Buffer, length: number) =>
  Buffer.from(hkdfSync("sha256", ikm, salt, info, length));

// Encrypts a payload for one device (RFC 8291, a single aes128gcm record).
export function encryptPayload(device: { p256dh: string; auth: string }, plaintext: Buffer, salt = randomBytes(16)) {
  const uaPublic = fromB64u(device.p256dh);
  const authSecret = fromB64u(device.auth);
  const ephemeral = createECDH("prime256v1");
  ephemeral.generateKeys();
  const asPublic = ephemeral.getPublicKey();
  const shared = ephemeral.computeSecret(uaPublic);

  const ikm = hkdf(shared, authSecret, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]), 32);
  const cek = hkdf(ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12);

  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, encrypted]);
}

// Sends one notification. gone = the device's address no longer exists (delete it).
export async function sendPush(device: PushDevice, payload: PushPayload): Promise<PushResult> {
  try {
    const body = encryptPayload(device, Buffer.from(JSON.stringify(payload)));
    const res = await fetch(device.endpoint, {
      method: "POST",
      headers: {
        Authorization: vapidHeader(device.endpoint),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(24 * 3600),
        Urgency: "normal",
        ...(payload.tag ? { Topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) } : {}),
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(8000),
    });
    return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
  } catch {
    return { ok: false, status: 0, gone: false };
  }
}
