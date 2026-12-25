import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import { fcmMessage, readMessages, readServiceAccount, secretMatches, sendPushes, signedAssertion } from "./push";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const account = { project_id: "demo", client_email: "sender@demo.example", private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString() };

test("only the right secret gets in", () => {
  assert.equal(secretMatches("Bearer abc", "abc"), true);
  assert.equal(secretMatches("Bearer abd", "abc"), false);
  assert.equal(secretMatches("Bearer ", ""), false);
  assert.equal(secretMatches(null, "abc"), false);
  assert.equal(secretMatches("Bearer undefined", undefined), false);
});

test("a missing or broken service account keeps it off", () => {
  assert.equal(readServiceAccount(undefined), null);
  assert.equal(readServiceAccount("{oops"), null);
  assert.equal(readServiceAccount('{"project_id":"x"}'), null);
  assert.equal(readServiceAccount(JSON.stringify(account))?.project_id, "demo");
});

test("bad messages are dropped", () => {
  assert.deepEqual(readMessages(null), []);
  assert.deepEqual(readMessages({ messages: "x" }), []);
  assert.deepEqual(readMessages({ messages: [null, { token: 1 }, { token: "t", title: "Hi" }] }), [{ token: "t", title: "Hi", body: null, link: null }]);
});

test("the link travels inside the part the app reads on tap", () => {
  const { message } = fcmMessage({ token: "t", title: "New enquiry", body: "2 BHK", link: "https://agent.brix4.com/dashboard/leads/1" });
  assert.deepEqual(JSON.parse(message.data.body), { link: "https://agent.brix4.com/dashboard/leads/1" });
  assert.equal(message.data.message, "2 BHK");
  assert.ok(Object.values(message.data).every((v) => typeof v === "string"), "Firebase accepts only text values");
});

test("signs in to Google with a valid signature", () => {
  const [head, claims, signature] = signedAssertion(account).split(".");
  assert.ok(createVerify("RSA-SHA256").update(`${head}.${claims}`).verify(publicKey, signature, "base64url"));
  assert.equal(JSON.parse(Buffer.from(claims, "base64url").toString()).iss, "sender@demo.example");
});

test("sends each message, and forgets only phones that are gone", async () => {
  const calls: string[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push(url);
    if (url.includes("oauth2")) return Response.json({ access_token: "a", expires_in: 3600 });
    const { token } = JSON.parse(init.body as string).message;
    if (token === "gone") return new Response('{"error":{"details":[{"errorCode":"UNREGISTERED"}]}}', { status: 404 });
    if (token === "wrong") return new Response('{"error":{"status":"INVALID_ARGUMENT"}}', { status: 400 });
    if (token === "offline") throw new Error("network");
    return Response.json({ name: "ok" });
  }) as unknown as typeof fetch;
  const m = (token: string) => ({ token, title: "Hi", body: null, link: null });
  assert.deepEqual(await sendPushes(account, ["a", "gone", "wrong", "offline", "b"].map(m), fake), { sent: 2, gone: ["gone"] });
  await sendPushes(account, [m("c")], fake);
  assert.equal(calls.filter((c) => c.includes("oauth2")).length, 1, "one Google sign-in is reused");
});
