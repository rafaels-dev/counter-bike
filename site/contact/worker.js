// counter.bike contact form: a Cloudflare Worker at https://api.counter.bike/contact.
//
// The site is static, so the form posts here. A message is sent only when the
// Turnstile token checks out at Siteverify (action "contact", a hostname of the
// site), the origin is the site, the IP is under the rate limit and the fields
// are sane. It goes out through Email Routing from contato@counter.bike to the
// addresses in the CONTACT_TO / CONTACT_CC secrets (verified destinations),
// with Reply-To set to the visitor. The addresses never reach the site or the
// repository.

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export const ACTION = "contact";
export const LIMITS = { name: 100, email: 254, message: 5000, minMessage: 10, body: 32 * 1024 };
/** E.164, as the form sends it (the country mask is applied in the browser by libphonenumber). */
const PHONE_RE = /^\+[1-9]\d{6,14}$/;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

function list(value) {
  return new Set(
    String(value ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
  );
}

function json(status, body, origin) {
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (origin) Object.assign(headers, cors(origin));
  return new Response(JSON.stringify(body), { status, headers });
}

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/** One line, no control characters (keeps headers and the subject clean). */
export function oneLine(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Checks the form fields; returns the clean values or the name of the first bad field. */
export function readFields(form) {
  const name = oneLine(form.get("name"));
  const email = oneLine(form.get("email")).toLowerCase();
  const message = String(form.get("message") ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .trim();
  const language = oneLine(form.get("language")).slice(0, 10);
  const phone = oneLine(form.get("phone")).replace(/[\s().-]/g, "");
  if (!name || name.length > LIMITS.name) return { error: "name" };
  if (email.length > LIMITS.email || !EMAIL_RE.test(email)) return { error: "email" };
  if (phone && !PHONE_RE.test(phone)) return { error: "phone" };
  if (message.length < LIMITS.minMessage || message.length > LIMITS.message) return { error: "message" };
  return { name, email, phone, message, language };
}

async function siteverify(env, token, ip) {
  const hostnames = list(env.TURNSTILE_HOSTNAMES);
  if (typeof token !== "string" || token.length === 0 || token.length > 2048 || hostnames.size === 0 || !env.TURNSTILE_SECRET) {
    return false;
  }
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
    if (ip) body.set("remoteip", ip);
    const r = await fetch(SITEVERIFY, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) return false;
    const result = await r.json();
    return result.success === true && result.action === ACTION && hostnames.has(result.hostname);
  } catch {
    return false; // network error or bad answer: fail closed
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") ?? "";
    const allowed = list(env.ALLOWED_ORIGINS).has(origin) ? origin : "";

    if (url.pathname !== "/contact") return new Response("Not found", { status: 404 });
    if (request.method === "OPTIONS") {
      return allowed ? new Response(null, { status: 204, headers: cors(allowed) }) : new Response(null, { status: 403 });
    }
    if (request.method !== "POST") return json(405, { ok: false, error: "method" }, allowed);
    if (!allowed) return json(403, { ok: false, error: "origin" });

    const length = Number(request.headers.get("Content-Length") ?? "0");
    if (!length || length > LIMITS.body) return json(413, { ok: false, error: "size" }, allowed);

    const ip = request.headers.get("CF-Connecting-IP") ?? "";
    if (env.RATE_LIMIT) {
      const { success } = await env.RATE_LIMIT.limit({ key: ip || "unknown" });
      if (!success) return json(429, { ok: false, error: "rate" }, allowed);
    }

    let form;
    try {
      form = await request.formData();
    } catch {
      return json(400, { ok: false, error: "form" }, allowed);
    }

    // Turnstile first: it is single-use, and nothing else is looked at without it.
    if (!(await siteverify(env, form.get("cf-turnstile-response"), ip))) {
      return json(403, { ok: false, error: "captcha" }, allowed);
    }

    // Honeypot: a person never sees this field. Pretend it went.
    if (oneLine(form.get("website"))) return json(200, { ok: true }, allowed);

    const fields = readFields(form);
    if (fields.error) return json(400, { ok: false, error: fields.error }, allowed);

    const to = [...list(env.CONTACT_TO)];
    const cc = [...list(env.CONTACT_CC)];
    if (to.length === 0) return json(500, { ok: false, error: "send" }, allowed);

    const text = [
      fields.message,
      "",
      "--",
      `${fields.name} <${fields.email}>`,
      `Celular: ${fields.phone || "não informado"}`,
      `Idioma do site: ${fields.language || "?"}`,
      `Enviado pelo formulário de contato de counter.bike (${origin}).`,
    ].join("\n");

    try {
      await env.EMAIL.send({
        from: { email: env.CONTACT_FROM ?? "contato@counter.bike", name: "counter.bike" },
        to,
        ...(cc.length ? { cc } : {}),
        replyTo: { email: fields.email, name: fields.name },
        subject: `[counter.bike] Contato de ${fields.name}`.slice(0, 200),
        text,
      });
    } catch (error) {
      console.error("contact send failed", error?.code ?? "", error?.message ?? error);
      return json(502, { ok: false, error: "send" }, allowed);
    }
    return json(200, { ok: true }, allowed);
  },
};
