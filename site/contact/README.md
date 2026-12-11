# Contact form Worker

`worker.js` is the Cloudflare Worker behind the site's contact form
(`components/ContactForm.tsx`). It runs at `https://api.counter.bike/contact`
(Worker `counter-bike-contact`, a custom domain of the `counter.bike` zone).

A message is sent only when, in this order:

1. the `Origin` is in `ALLOWED_ORIGINS` (the site);
2. the body is at most 32 KB;
3. the IP is under the rate limit (`RATE_LIMIT`: 3 a minute; approximate, it
   lets a few more through at first);
4. the Turnstile token passes Siteverify with action `contact` and a hostname in
   `TURNSTILE_HOSTNAMES` (fails closed when Siteverify cannot be reached; a token
   works once);
5. the honeypot field `website` is empty (if not, it answers "sent" and drops it);
6. name, e-mail and message are valid (control characters stripped, so nothing
   can be injected into the headers).

It then sends a plain-text e-mail through Email Routing, from
`contato@counter.bike` to `CONTACT_TO` with a copy to `CONTACT_CC`, with
`Reply-To` set to the visitor. Both addresses must be **verified destination
addresses** of Email Routing (Cloudflare → Email → Email Routing → Destination
addresses); an unverified one makes the send fail.

Errors come back as `{ ok: false, error }`; the codes are the keys of
`contact.errors` in `messages/*.json`.

## Secrets

Never in this folder: `TURNSTILE_SECRET` (the widget's secret), `CONTACT_TO`
and `CONTACT_CC` (the addresses, so they never become public).

```bash
npx wrangler secret put CONTACT_TO      # run from site/contact
```

## Deploy and test

```bash
npm test                     # from site/: node --test on worker.test.mjs
npx wrangler deploy          # from site/contact (wrangler.jsonc)
```

To test the form from `npm run dev` (127.0.0.1:3100), the Worker must also
accept `http://127.0.0.1:3100` in `ALLOWED_ORIGINS` and `127.0.0.1` in
`TURNSTILE_HOSTNAMES` (the widget already allows localhost and 127.0.0.1).
Do not leave them in production.
