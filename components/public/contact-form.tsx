"use client";
import { useState, type FormEvent } from "react";
import { contactDraft, type DraftFields } from "./contact-draft";

export function ContactForm({
  english = false,
  fallback,
  deliveryEnabled,
}: {
  english?: boolean;
  fallback?: string;
  deliveryEnabled: boolean;
}) {
  const [state, setState] = useState<"ready" | "sending" | "done" | "error">(
    "ready",
  );
  const empty = { name: "", email: "", subject: "", message: "" };
  const [draft, setDraft] = useState<DraftFields>(empty);
  const mailto = contactDraft(fallback, draft, english);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deliveryEnabled || state === "sending") return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries());
    setState("sending");
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!response.ok) throw new Error();
      form.reset();
      setDraft(empty);
      setState("done");
    } catch {
      setState("error");
    }
  }
  return (
    <form
      className="bk-contact"
      method="post"
      action="/api/contact"
      onSubmit={submit}
      onChange={(event) => {
        const fields = new FormData(event.currentTarget);
        const read = (key: string) => String(fields.get(key) || "");
        setDraft({
          name: read("name"),
          email: read("email"),
          subject: read("subject"),
          message: read("message"),
        });
      }}
    >
      <h2>{english ? "Write to us" : "Skriv til oss"}</h2>
      <p>{english ? "Name, email and message are required. Subject is optional." : "Navn, e-post og melding er obligatoriske. Emne er valgfritt."}</p>
      <label>
        {english ? "Name" : "Navn"}
        <input name="name" required maxLength={100} autoComplete="name" />
      </label>
      <label>
        {english ? "Email" : "E-post"}
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
        />
      </label>
      <label>
        {english ? "Subject" : "Emne"}
        <input name="subject" maxLength={150} />
      </label>
      <label>
        {english ? "Message" : "Melding"}
        <textarea name="message" required maxLength={4000} rows={5} />
      </label>
      <div hidden>
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <p>
        {deliveryEnabled
          ? english
            ? "Send via the form or open a draft in your email app."
            : "Send via skjemaet eller åpne et utkast i e-postprogrammet ditt."
          : english
            ? "Open your email app to review and send the message yourself."
            : "Åpne e-postprogrammet ditt for å se gjennom og sende meldingen selv."}{" "}
        <a href={english ? "/personvern/?lang=en" : "/personvern/"}>
          {english ? "Privacy" : "Personvern"}
        </a>
      </p>
      {deliveryEnabled && (
        <button
          className="bk-button bk-solid"
          type="submit"
          disabled={state === "sending"}
        >
          {state === "sending"
            ? english
              ? "Sending…"
              : "Sender …"
            : english
              ? "Send message"
              : "Send melding"}{" "}
          <span aria-hidden="true">→</span>
        </button>
      )}
      <p role="status">
        {state === "done"
          ? english
            ? "Your message has been sent."
            : "Meldingen er sendt."
          : state === "error"
            ? english
              ? "Delivery failed. Your text has been kept. Use the contact details above or retry."
              : "Meldingen kunne ikke leveres. Teksten din er bevart. Bruk kontaktopplysningene over eller prøv igjen."
            : ""}
      </p>
      {mailto && (
        <a
          className={deliveryEnabled ? "bk-more" : "bk-button bk-solid"}
          href={mailto}
        >
          {english ? "Open email draft" : "Åpne e-postutkast"}{" "}
          <span aria-hidden="true">↗</span>
        </a>
      )}
    </form>
  );
}
