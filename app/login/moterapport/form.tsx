"use client";
import { useState } from "react";
export default function ReportEditor({
  text,
  version,
}: {
  text: string;
  version: number;
}) {
  const [body, setBody] = useState(text),
    [message, setMessage] = useState(""),
    [busy, wait] = useState(false);
  return (
    <details className="bk-panel">
      <summary>Rediger rapport</summary>
      <form
        className="bk-form"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          setMessage("");
          try {
            const r = await fetch("/api/editor/report", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ body, version }),
            });
            if (!r.ok) throw new Error((await r.json()).error);
            location.reload();
          } catch (e) {
            setMessage(e instanceof Error ? e.message : "Lagringen mislyktes.");
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Tekst til personer med rapporttilgang
          <textarea
            rows={14}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <button disabled={busy}>Lagre for gruppen</button>
        <p role="alert">{message}</p>
      </form>
    </details>
  );
}
