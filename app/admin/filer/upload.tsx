"use client";
import { useState } from "react";
import { upload } from "@vercel/blob/client";
import type { Site } from "../../../lib/types";
export default function Upload({ site }: { site: Site }) {
  const [message, set] = useState(""),
    [busy, working] = useState(false);
  return (
    <form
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
        if (!ext || !types[ext]) {
          set("Velg MP3, JPG, PNG eller WebP.");
          return;
        }
        working(true);
        set("Laster opp …");
        try {
          await upload(site + "/" + crypto.randomUUID() + "." + ext, file, {
            access: "private",
            contentType: types[ext],
            multipart: file.size > 4_000_000,
            handleUploadUrl: "/api/media/token",
            clientPayload: file.name,
          });
          set("Lastet opp privat. Oppdater siden for å se godkjenningskøen.");
        } catch {
          set("Opplastingen mislyktes. Kontroller tilkobling og prøv igjen.");
        } finally {
          working(false);
        }
      }}
    >
      <label>
        Velg lydfil eller bilde{" "}
        <input
          type="file"
          name="file"
          required
          accept=".mp3,.jpg,.jpeg,.webp,.png"
        />
      </label>{" "}
      <button disabled={busy}>Last opp privat</button>
      <p role="status">{message}</p>
    </form>
  );
}
