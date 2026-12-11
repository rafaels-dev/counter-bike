"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { CONTACT, type Locale, type Messages } from "@/lib/site";

type Turnstile = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
type Status = "idle" | "sending" | "sent" | keyof Messages["contact"]["errors"];

function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = SCRIPT;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile"))));
    script.addEventListener("error", () => reject(new Error("turnstile")));
  });
}

/**
 * The contact form. It posts to the Worker in `site/contact/` with the
 * Turnstile token; the Worker checks it and sends the e-mail. The address it
 * goes to lives only in the Worker's secrets.
 */
export function ContactForm({ locale, t }: { locale: Locale; t: Messages["contact"] }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    let gone = false;
    loadTurnstile()
      .then((turnstile) => {
        if (gone || !box.current) return;
        widget.current = turnstile.render(box.current, {
          sitekey: CONTACT.sitekey,
          action: "contact",
          language: locale.toLowerCase(),
          theme: "light",
          callback: (value: string) => setToken(value),
          "expired-callback": () => setToken(""),
          "error-callback": () => setToken(""),
        });
      })
      .catch(() => !gone && setStatus("captcha"));
    return () => {
      gone = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [locale]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      setStatus("captcha");
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("cf-turnstile-response", token);
    data.set("language", locale);
    setStatus("sending");
    try {
      const r = await fetch(CONTACT.endpoint, { method: "POST", body: new URLSearchParams(data as unknown as Record<string, string>) });
      const body = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (r.ok && body.ok) {
        form.reset();
        setStatus("sent");
      } else {
        const known = body.error && body.error in t.errors ? (body.error as keyof Messages["contact"]["errors"]) : "send";
        setStatus(known);
      }
    } catch {
      setStatus("network");
    } finally {
      // A token is good for one try only.
      setToken("");
      if (widget.current) window.turnstile?.reset(widget.current);
    }
  }

  const error = status !== "idle" && status !== "sending" && status !== "sent" ? t.errors[status] : "";
  return (
    <form className="contact plate" onSubmit={submit}>
      <label>
        <span>{t.name}</span>
        <input name="name" type="text" autoComplete="name" required maxLength={100} />
      </label>
      <label>
        <span>{t.email}</span>
        <input name="email" type="email" autoComplete="email" required maxLength={254} />
      </label>
      <label>
        <span>{t.message}</span>
        <textarea name="message" required minLength={10} maxLength={5000} rows={7} />
      </label>
      {/* Honeypot: hidden from people, filled in by bots. */}
      <label className="contact__trap" aria-hidden="true">
        <span>Website</span>
        <input name="website" type="text" tabIndex={-1} autoComplete="off" />
      </label>
      <div className="contact__captcha" ref={box} />
      <button className="btn btn--primary" type="submit" disabled={status === "sending"}>
        {status === "sending" ? t.sending : t.send}
      </button>
      <p className="contact__status" role="status" aria-live="polite" data-tone={status === "sent" ? "ok" : error ? "error" : undefined}>
        {status === "sent" ? t.sent : error}
      </p>
      <p className="small">{t.privacy}</p>
    </form>
  );
}
