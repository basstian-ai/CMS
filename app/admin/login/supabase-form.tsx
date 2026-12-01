"use client";

import { useState, type FormEvent } from "react";

type Mode = "email" | "enroll" | "verify";

export default function SupabaseLoginForm({ mode }: { mode: Mode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [enrollment, setEnrollment] = useState<{ image: string; secret: string } | null>(null);
  const setup = mode === "enroll" && !enrollment;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const action = mode === "email" ? "email" : setup ? "enroll" : "verify";
    setBusy(true);
    setError("");
    try {
      const response = await fetch(event.currentTarget.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, action }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Innloggingen kunne ikke fullføres.");
      if (action === "email") setSent(true);
      else if (action === "verify") window.location.assign("/admin");
      else if (result.alreadyEnrolled) window.location.reload();
      else setEnrollment({ image: result.image, secret: result.secret });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Innloggingen kunne ikke fullføres.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return <p role="status">Hvis e-postadressen har redaktørtilgang, får du en innloggingslenke. Åpne lenken i samme nettleser som du brukte her.</p>;
  }
  return (
    <form className="bk-form" method="post" action="/api/editor/supabase" onSubmit={submit}>
      {mode === "email" ? (
        <label>
          E-post
          <input name="email" type="email" autoComplete="email" autoCapitalize="none" required maxLength={254} />
        </label>
      ) : (
        <>
          {enrollment && (
            <>
              <p>Skann QR-koden med autentiseringsappen din, eller legg inn nøkkelen manuelt.</p>
              <img src={enrollment.image} alt="QR-kode for autentiseringsappen" width={180} height={180} />
              <details>
                <summary>Vis oppsettsnøkkel</summary>
                <code>{enrollment.secret}</code>
              </details>
            </>
          )}
          {!setup && (
            <label>
              Sekssifret kode fra autentiseringsappen
              <input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required />
            </label>
          )}
        </>
      )}
      <button disabled={busy}>
        {busy ? "Vent litt …" : mode === "email" ? "Send innloggingslenke" : setup ? "Sett opp autentiseringsapp" : "Bekreft og logg inn"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
