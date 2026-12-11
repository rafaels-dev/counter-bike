// node --test site/contact
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import worker, { oneLine, readFields } from "./worker.js";

const ORIGIN = "https://counter.bike";
let sent;
let verify;
const realFetch = globalThis.fetch;

function env(extra = {}) {
  return {
    ALLOWED_ORIGINS: "https://counter.bike,https://www.counter.bike",
    TURNSTILE_HOSTNAMES: "counter.bike,www.counter.bike",
    TURNSTILE_SECRET: "secret",
    CONTACT_TO: "to@example.com",
    CONTACT_CC: "cc@example.com",
    EMAIL: { send: async (m) => void sent.push(m) },
    RATE_LIMIT: { limit: async () => ({ success: true }) },
    ...extra,
  };
}

function post(fields, { origin = ORIGIN, path = "/contact" } = {}) {
  const body = new URLSearchParams({
    name: "Ana",
    email: "ana@example.org",
    message: "Olá, queria usar na minha cidade.",
    language: "pt-BR",
    "cf-turnstile-response": "token",
    ...fields,
  }).toString();
  return new Request(`https://api.counter.bike${path}`, {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": String(body.length),
      "CF-Connecting-IP": "203.0.113.9",
    },
    body,
  });
}

beforeEach(() => {
  sent = [];
  verify = { success: true, action: "contact", hostname: "counter.bike" };
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    assert.equal(init.body.get("secret"), "secret");
    assert.equal(init.body.get("remoteip"), "203.0.113.9");
    return new Response(JSON.stringify(verify));
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("sends a valid message to the secret addresses with Reply-To the visitor", async () => {
  const r = await worker.fetch(post({}), env());
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ["to@example.com"]);
  assert.deepEqual(sent[0].cc, ["cc@example.com"]);
  assert.deepEqual(sent[0].replyTo, { email: "ana@example.org", name: "Ana" });
  assert.equal(sent[0].from.email, "contato@counter.bike");
  assert.match(sent[0].text, /minha cidade/);
  assert.match(sent[0].text, /Celular: não informado/);
});

test("an optional mobile number in E.164 goes into the e-mail", async () => {
  const r = await worker.fetch(post({ phone: "+5531991234567" }), env());
  assert.equal(r.status, 200);
  assert.match(sent[0].text, /Celular: \+5531991234567/);
});

test("refuses a failed, wrong-action or wrong-host Turnstile token", async () => {
  for (const bad of [{ success: false }, { action: "login" }, { hostname: "localhost" }]) {
    verify = { success: true, action: "contact", hostname: "counter.bike", ...bad };
    const r = await worker.fetch(post({}), env());
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error, "captcha");
  }
  assert.equal(sent.length, 0);
});

test("refuses without a token and when Siteverify cannot be reached", async () => {
  assert.equal((await worker.fetch(post({ "cf-turnstile-response": "" }), env())).status, 403);
  globalThis.fetch = async () => {
    throw new Error("down");
  };
  assert.equal((await worker.fetch(post({}), env())).status, 403);
  assert.equal(sent.length, 0);
});

test("refuses another origin, other methods and paths", async () => {
  assert.equal((await worker.fetch(post({}, { origin: "https://evil.example" }), env())).status, 403);
  assert.equal((await worker.fetch(post({}, { path: "/" }), env())).status, 404);
  const get = new Request("https://api.counter.bike/contact", { headers: { Origin: ORIGIN } });
  assert.equal((await worker.fetch(get, env())).status, 405);
  const pre = new Request("https://api.counter.bike/contact", { method: "OPTIONS", headers: { Origin: ORIGIN } });
  assert.equal((await worker.fetch(pre, env())).status, 204);
  assert.equal(sent.length, 0);
});

test("rate limit answers 429 before anything else", async () => {
  const r = await worker.fetch(post({}), env({ RATE_LIMIT: { limit: async () => ({ success: false }) } }));
  assert.equal(r.status, 429);
  assert.equal(sent.length, 0);
});

test("honeypot pretends success and sends nothing", async () => {
  const r = await worker.fetch(post({ website: "http://spam.example" }), env());
  assert.equal(r.status, 200);
  assert.equal(sent.length, 0);
});

test("bad fields", async () => {
  for (const [fields, error] of [
    [{ name: "" }, "name"],
    [{ email: "not-an-email" }, "email"],
    [{ email: "a@b.c\r\nBcc: x@y.z" }, "email"],
    [{ phone: "31991234567" }, "phone"],
    [{ phone: "+55 abc" }, "phone"],
    [{ phone: "+5531\nBcc: x" }, "phone"],
    [{ message: "oi" }, "message"],
    [{ message: "x".repeat(5001) }, "message"],
  ]) {
    const r = await worker.fetch(post(fields), env());
    assert.equal(r.status, 400, error);
    assert.equal((await r.json()).error, error);
  }
  assert.equal(sent.length, 0);
});

test("a send failure answers 502", async () => {
  const r = await worker.fetch(post({}), env({ EMAIL: { send: async () => { throw Object.assign(new Error("no"), { code: "E_DELIVERY_FAILED" }); } } }));
  assert.equal(r.status, 502);
});

test("oneLine and readFields clean header injection", () => {
  assert.equal(oneLine("Ana\r\nBcc: x@y.z"), "Ana Bcc: x@y.z");
  const form = new URLSearchParams({ name: "Ana\nX", email: "ANA@Example.org", message: "linha 1\r\nlinha 2 ok" });
  assert.deepEqual(readFields(form), { name: "Ana X", email: "ana@example.org", phone: "", message: "linha 1\nlinha 2 ok", language: "" });
});
