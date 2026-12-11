# Contact form Worker

`worker.js` is the Cloudflare Worker behind the site's contact form
(`components/ContactForm.tsx`, page `/contact/`). The site is a static export,
so it has no server of its own: the form posts here.

| | |
|---|---|
| Worker | `counter-bike-contact` (account of the `counter.bike` zone) |
| URL | `https://api.counter.bike/contact` (custom domain; `workers.dev` is off) |
| Turnstile widget | "counter.bike contact form", managed mode, domains `counter.bike`, `localhost`, `127.0.0.1` (subdomains such as `www` are included) |
| E-mail | Email Routing on `counter.bike`, sending from `contato@counter.bike` |

The site side lives in `CONTACT` (`lib/site.ts`): the endpoint and the Turnstile
**sitekey**, which is public by design. Nothing secret is in the site.

## What happens to a message

A message is sent only when, in this order:

1. the request is a `POST` to `/contact` (`OPTIONS` answers the CORS preflight;
   anything else is 404/405);
2. its `Origin` is in `ALLOWED_ORIGINS`;
3. the body is between 1 byte and 32 KB;
4. the IP (`CF-Connecting-IP`) is under the rate limit (`RATE_LIMIT`);
5. the Turnstile token passes Siteverify with `success`, action `contact` and a
   hostname in `TURNSTILE_HOSTNAMES`. It fails closed: no token, a token over
   2048 characters, Siteverify down or a bad answer all refuse. A token works
   once, so the form resets the widget after every try;
6. the honeypot field `website` is empty (bots fill it). If not, it answers
   "sent" and drops the message;
7. name (1–100), e-mail (valid, up to 254), mobile (optional; if given, E.164:
   `+` and 7–15 digits) and message (10–5000 characters) are valid. Control characters are stripped and the name and e-mail become a
   single line, so nothing can be injected into the e-mail headers.

It then sends one plain-text e-mail to `CONTACT_TO`, with a copy to
`CONTACT_CC`, `Reply-To` set to the visitor (so "Reply" answers them) and the
subject `[counter.bike] Contato de <name>`. The body is the message followed by
the name, the e-mail, the mobile number (or "não informado") and the language
of the page it was sent from.

The mobile field in the form is `react-phone-number-input`: a country dropdown
with flags (bundled with the site, not loaded from another server) and the
number typed in that country's format. The masks and the validity check come
from `libphonenumber-js`, a port of Google's libphonenumber, so they follow
each country's numbering plan. The browser refuses an incomplete number before
sending (error `phone`) and sends it as E.164 (`+5531991234567`); the Worker
checks the E.164 shape again. Country names are in the page language, from the
browser's `Intl.DisplayNames`; the starting country follows the page language
(`DEFAULT_COUNTRY` in `ContactForm.tsx`: pt-BR → Brazil, en → United States…).

Answers are JSON: `{ "ok": true }` or `{ "ok": false, "error": "<code>" }`.
The codes are the keys of `contact.errors` in `messages/*.json`, which the form
shows translated: `origin`, `method`, `size`, `rate`, `form`, `captcha`,
`name`, `email`, `phone`, `message`, `send` (plus `network`, set by the form itself when
the Worker cannot be reached).

## Variables, secrets and bindings

Plain variables are in `wrangler.jsonc` (`vars`). Secrets are set with
`wrangler secret put` and are **never** written in this folder, in the site or
anywhere in the repository.

| Name | Kind | What it is | Value in production |
|---|---|---|---|
| `ALLOWED_ORIGINS` | variable | Comma-separated origins (scheme + host + port) the form may be posted from. Any other origin gets `403 origin` and no CORS header. Only a browser guard: a script can fake `Origin`, which is why Turnstile is the real check. | `https://counter.bike,https://www.counter.bike` |
| `TURNSTILE_HOSTNAMES` | variable | Comma-separated hostnames Siteverify must report for the token, i.e. the pages where the widget was solved. A token solved anywhere else is refused. Empty = every message refused. | `counter.bike,www.counter.bike` |
| `CONTACT_FROM` | variable | Sender address. Must be on a domain with Email Routing (`counter.bike`) and match `allowed_sender_addresses` of the `EMAIL` binding. Defaults to `contato@counter.bike`. | `contato@counter.bike` |
| `TURNSTILE_SECRET` | secret | The Turnstile widget's secret key, sent to Siteverify with each token. Missing = every message refused. Find it in Cloudflare → Turnstile → the widget → Settings. | (secret) |
| `CONTACT_TO` | secret | Where messages go. Comma-separated if more than one. Each address must be a **verified destination address** of Email Routing. Missing = `500 send`. | (secret) |
| `CONTACT_CC` | secret | Optional copy, same rules as `CONTACT_TO`. Leave unset for no copy. | (secret) |
| `EMAIL` | binding `send_email` | The Email Routing sender. `allowed_sender_addresses` limits the sender to `contato@counter.bike`; the recipients are not listed here on purpose (they would be public), the account already only delivers to verified destinations. | — |
| `RATE_LIMIT` | binding `ratelimit` | Limit per IP: 3 requests a minute (`namespace_id` 1001). It is approximate and counted per Cloudflare location, so a burst may get a few more through before `429 rate`. Without the binding there is no limit. | 3 / 60 s |

The recipient addresses are secrets so they never become public: the
repository is open and anything in `wrangler.jsonc` or the site would be read
by anyone.

## Setup from scratch

What was done once in the Cloudflare account (Dec/2026), in case it has to be
redone:

1. **Email Routing** on the `counter.bike` zone (Email → Email Routing →
   Enable). It adds the MX and SPF records; the domain had no e-mail before.
2. **Destination addresses**: add each recipient (Email Routing → Destination
   addresses) and click the link Cloudflare sends to it. An unverified address
   makes every send fail (`502 send`, `E_RECIPIENT_NOT_ALLOWED` in the logs).
3. **Turnstile widget** for `counter.bike`, `localhost` and `127.0.0.1`, managed
   mode; its sitekey goes in `CONTACT.sitekey` (`lib/site.ts`), its secret in
   `TURNSTILE_SECRET`.
4. **Deploy** the Worker and set the secrets:

```bash
cd site/contact
npx wrangler deploy
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put CONTACT_TO
npx wrangler secret put CONTACT_CC        # optional
```

`wrangler deploy` keeps the secrets already set. Changing a recipient is only
`wrangler secret put CONTACT_TO` (after verifying the new address), no deploy
and no change to the site.

## Tests

```bash
npm test          # from site/: node --test on worker.test.mjs (no Cloudflare needed)
```

They cover a good message, a refused token (failed, wrong action, wrong
hostname, missing, Siteverify down), another origin, other methods and paths,
the rate limit, the honeypot, bad fields (mobile included), header injection
and a failed send.

To try the real form from `npm run dev` (http://127.0.0.1:3100), the Worker
must temporarily accept that origin and hostname: add `http://127.0.0.1:3100`
to `ALLOWED_ORIGINS` and `127.0.0.1` to `TURNSTILE_HOSTNAMES`, test, then put
the production values back. Never leave them in production. Logs of failed
sends: Cloudflare → Workers → `counter-bike-contact` → Logs (observability is
on).
