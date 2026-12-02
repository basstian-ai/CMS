"use client";
import { useState } from "react";
import { upload } from "@vercel/blob/client";
import type { Site } from "../../../lib/types";
export default function Upload({ site, audioOnly }: { site: Site; audioOnly: boolean }) {
  const [message, set] = useState(""),
    [busy, working] = useState(false),
    [pending, remember] = useState("");
  async function complete(path: string) {
    const r = await fetch("/api/media/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });
    if (!r.ok) throw new Error("Mottak kunne ikke bekreftes.");
    location.assign("/admin/filer?vis=opplastinger");
  }
  return (
    <form
      className="bk-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const file = new FormData(e.currentTarget).get("file");
        if (!(file instanceof File) || !file.size) return;
        const ext = file.name.split(".").pop()?.toLowerCase();
        const types: Record<string, string> = {
          mp3: "audio/mpeg",
          jpg: "image/jpeg",
          jpeg: "image/jpeg",
          webp: "image/webp",
          png: "image/png",
        };
        if (!ext || !types[ext] || (audioOnly && ext !== "mp3")) {
          set(audioOnly ? "Velg en MP3-fil." : "Velg MP3, JPG, PNG eller WebP.");
          return;
        }
        working(true);
        set("Laster opp …");
        try {
          const path = site + "/" + crypto.randomUUID() + "." + ext;
          await upload(path, file, {
            access: "private",
            contentType: types[ext],
            multipart: file.size > 4_000_000,
            handleUploadUrl: "/api/media/token",
            clientPayload: JSON.stringify({ name: file.name, size: file.size }),
          });
          remember(path);
          set("Kontrollerer mottatt fil …");
          await complete(path);
        } catch {
          set("Opplastingen mislyktes. Kontroller tilkobling og prøv igjen.");
        } finally {
          working(false);
        }
      }}
    >
      <label>
        <span id="upload-label">{audioOnly ? "Velg MP3-fil" : "Velg lydfil eller bilde"}</span>
        <input
          aria-labelledby="upload-label"
          aria-describedby="upload-formats"
          type="file"
          name="file"
          required
          accept={audioOnly ? ".mp3" : ".mp3,.jpg,.jpeg,.webp,.png"}
        />
        <small className="bk-field-hint" id="upload-formats">{audioOnly ? "MP3, opptil 300 MB." : "MP3, JPG, PNG eller WebP."}</small>
      </label>
      <button disabled={busy}>Last opp privat</button>
      {pending && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            working(true);
            try {
              await complete(pending);
            } catch {
              set("Mottaket kunne ikke bekreftes. Prøv igjen.");
            } finally {
              working(false);
            }
          }}
        >
          Kontroller mottatt fil på nytt
        </button>
      )}
      <p role="status">{message}</p>
    </form>
  );
}
