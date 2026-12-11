# counter.bike — site

The project's public site: a static Next.js export, designed with the
[Hallmark](https://github.com/Nutlope/hallmark) skill (theme Wayfind).

```bash
npm install
npm run dev        # http://127.0.0.1:3100
npm run build      # static files in out/
npm run typecheck
npm test           # the contact form's Worker (contact/)
```

## Languages

The same eight as the app (`lib/site.ts` → `LOCALES`). Portuguese, the default
(`DEFAULT_LOCALE`), is served at `/`,
the others at `/<code>/` in lowercase (`/en/`, `/es/`…). Texts live in
`messages/<code>.json`, all with the same keys as `en.json`. A first-time visitor
on `/` whose browser prefers another supported language is sent to it once; the
language picked in the menu is remembered (`localStorage` `cb:language`).

Adding a language: add it to `LOCALES` and `LOCALE_NAMES`, then create
`messages/<code>.json`.

## Pages

Besides the home page, every language has `/download/`, `/contributors/`,
`/credits/`, `/donate/` and `/contact/` (`PAGES` in `lib/site.ts`, bodies in `components/Subpages.tsx`).

- **Download** (`lib/release.ts`, `components/Download.tsx`): offers the
  visitor's own system first and lists every installer. The links are the
  release files themselves, so a click downloads without opening GitHub. The
  latest release is read from the GitHub API at build time and again in the
  browser; the constant `FALLBACK` is used when GitHub cannot be reached.
- **Credits** (`lib/credits.ts`): the licence in plain words and the open-source
  projects the app is built on. A new dependency that ships with the app gets a
  row there and a line in `credits.roles` of every `messages/*.json`.
- **Contributors** (`lib/contributors.ts`): one card per person or group, with a
  square photo or logo from `public/people/` (the initials when there is none).
- **Donate**: the channels are the `DONATE` list in `lib/site.ts`. While it is
  empty the page says donations are not open yet. Below them, Pix for donors in
  Brazil (`lib/pix.ts`): the QR code is a static BR Code (key, no amount) made
  at build time with `qrcode`, and the same text goes to the "copy" button.
  Under it, donors who want to be on the contributors list are sent to the
  contact form.

- **Contact** (`components/ContactForm.tsx`): name, e-mail, mobile (optional,
  country with flag and the number in that country's format) and message, behind
  Cloudflare Turnstile. The site is static, so the form posts to a Worker at
  `https://api.counter.bike/contact` (`contact/`, see its README) that checks
  the token and sends the e-mail. Endpoint and sitekey in `CONTACT`
  (`lib/site.ts`); the addresses the messages go to are only in the Worker's
  secrets (`CONTACT_TO`, `CONTACT_CC`), never in the site or the repository.

## Pictures

Everything in `public/shots/` is a real capture of the app or a frame of a final
video it rendered. The screens and the video frames exist once per language, in
`public/shots/<code in lowercase>/`, taken with the app set to that language;
`components/Shot.tsx` maps each one to its place on the page.

## Deploy (Vercel)

Project `counter-bike` on Vercel, linked to this repository with root directory
`site`; a push to `main` publishes. The domain's DNS is at Cloudflare (two `A`
records and the `www` CNAME, not proxied). `vercel.json` sends the old `/pt-br/`
addresses to the root.

The contact form's Worker is **not** part of this deploy: it runs on Cloudflare
at `api.counter.bike` and is deployed with `wrangler deploy` from `contact/`.
The same zone has Email Routing on (MX and SPF records for `counter.bike`),
which the Worker uses to send the messages. Its variables, secrets and setup
are explained in [`contact/README.md`](contact/README.md).

## Design system

`styles/tokens.css` and `styles/base.css` come from the Hallmark scaffold;
`styles/site.css` starts with the Hallmark stamp (do not move it) and holds the
page. Check a change with:

```bash
node ../.claude/skills/hallmark/scripts/sloplint.mjs styles --genre modern-minimal --render --url http://127.0.0.1:3100/
```

(the render tier needs `puppeteer-core`; point `HALLMARK_PUPPETEER` at a folder that has it).
