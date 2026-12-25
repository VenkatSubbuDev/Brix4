import { createSign, timingSafeEqual } from "node:crypto";

// Sends phone notifications through Firebase Cloud Messaging (HTTP v1). Server only.
// The database posts new notifications to /api/push; see migration 20261229000000 and docs/phone-notifications.md.

export type PushMessage = { token: string; title: string; body: string | null; link: string | null };
type ServiceAccount = { project_id: string; client_email: string; private_key: string };

/** The Firebase service account from FIREBASE_SERVICE_ACCOUNT (the downloaded JSON file's text), or null. */
export function readServiceAccount(raw: string | undefined): ServiceAccount | null {
  try {
    const a = JSON.parse(raw ?? "") as Partial<ServiceAccount>;
    return a.project_id && a.client_email && a.private_key ? (a as ServiceAccount) : null;
  } catch {
    return null;
  }
}

export function secretMatches(header: string | null, secret: string | undefined) {
  if (!secret || !header) return false;
  const [a, b] = [Buffer.from(header), Buffer.from(`Bearer ${secret}`)];
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Keeps only well-formed messages, at most 500 a call. */
export function readMessages(body: unknown): PushMessage[] {
  const list = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(list)) return [];
  return list
    .filter((m): m is PushMessage => !!m && typeof m.token === "string" && typeof m.title === "string")
    .slice(0, 500)
    .map((m) => ({ token: m.token, title: m.title.slice(0, 200), body: typeof m.body === "string" ? m.body.slice(0, 300) : null, link: typeof m.link === "string" ? m.link : null }));
}

/** The shape expo-notifications shows by itself, with the app open, closed or in the background: text in `data`, extras as JSON in `body`. */
export const fcmMessage = (m: PushMessage) => ({
  message: {
    token: m.token,
    data: { title: m.title, message: m.body ?? "", channelId: "updates", body: JSON.stringify({ link: m.link }) },
    android: { priority: "HIGH", ttl: "86400s" }
  }
});

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");

export function signedAssertion(a: ServiceAccount, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const text = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: a.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: TOKEN_URL, iat, exp: iat + 3600 })}`;
  return `${text}.${createSign("RSA-SHA256").update(text).sign(a.private_key, "base64url")}`;
}

let cached: { token: string; until: number } | null = null;

async function accessToken(a: ServiceAccount, send: typeof fetch) {
  if (cached && cached.until > Date.now()) return cached.token;
  const res = await send(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: signedAssertion(a) })
  });
  if (!res.ok) throw new Error(`Google sign-in for Firebase failed (${res.status})`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, until: Date.now() + (j.expires_in - 300) * 1000 };
  return cached.token;
}

/** Sends each message. `gone` lists phones that no longer have the app, so they can be forgotten. */
export async function sendPushes(a: ServiceAccount, messages: PushMessage[], send: typeof fetch = fetch) {
  const token = await accessToken(a, send);
  const gone: string[] = [];
  let sent = 0;
  const one = async (m: PushMessage) => {
    const res = await send(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(fcmMessage(m))
    });
    if (res.ok) sent++;
    else {
      const text = await res.text();
      // Only this code means the phone is gone for good; anything else may be our mistake or a passing fault.
      if (res.status === 404 && text.includes("UNREGISTERED")) gone.push(m.token);
      else console.error("Firebase refused a notification", res.status, text.slice(0, 300));
    }
  };
  for (let i = 0; i < messages.length; i += 20) await Promise.allSettled(messages.slice(i, i + 20).map(one));
  return { sent, gone };
}
