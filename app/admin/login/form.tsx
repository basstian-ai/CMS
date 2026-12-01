"use client";
import { useState } from "react";
export default function LoginForm({
  report,
  returnHere = false,
}: {
  report: boolean;
  returnHere?: boolean;
}) {
  const [busy, wait] = useState(false),
    [message, notify] = useState("");
  return (
    <form
      className="bk-form"
      method="post"
      action="/api/editor/login"
      onSubmit={async (e) => {
        e.preventDefault();
        const values = Object.fromEntries(new FormData(e.currentTarget));
        wait(true);
        notify("");
        try {
          const res = await fetch(e.currentTarget.action, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          });
          if (!res.ok) throw new Error((await res.json()).error);
          if (returnHere) {
            window.location.reload();
            return;
          }
          window.location.assign(report ? "/login/moterapport" : "/admin");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Kunne ikke logge inn.");
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        Brukernavn
        <input
          name="id"
          required
          autoComplete="username"
          autoCapitalize="none"
        />
      </label>
      <label>
        Passord
        <input
          type="password"
          name="password"
          required
          autoComplete="current-password"
        />
      </label>
      <label>
        <span id="code-label">Engangskode</span>
        <input
          name="code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="one-time-code"
          aria-labelledby="code-label"
          aria-describedby="code-hint"
        />
        <small className="bk-field-hint" id="code-hint">Seks sifre fra autentiseringsappen hvis kontoen bruker tofaktor.</small>
      </label>
      <button disabled={busy}>{busy ? "Logger inn …" : "Logg inn"}</button>
      <p role="alert">{message}</p>
    </form>
  );
}
