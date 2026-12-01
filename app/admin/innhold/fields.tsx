"use client";
import { useRef, useState } from "react";
import { Gallery } from "../filer/gallery";
import type { LibraryFile } from "../../../lib/cms/media-library";

export function MediaField({
  label,
  value,
  files,
  onChange,
}: {
  label: string;
  value?: string;
  files: LibraryFile[];
  onChange: (v: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const noun = label === "Lyd" ? "lydfil" : "bilde";
  const selected = files.find((f) => f.url === value);
  return (
    <fieldset className="bk-media-field">
      <legend>{label}</legend>
      {selected?.type.startsWith("image/") && (
        <img
          className="bk-selected-image"
          src={selected.url}
          alt={selected.label}
          width={140}
          height={90}
        />
      )}
      {selected && <strong>{selected.label}</strong>}
      <button type="button" className="bk-secondary" onClick={() => {
        setOpen(true);
        dialog.current?.showModal();
      }}>{value ? "Bytt" : "Velg"} {noun}</button>
      <dialog ref={dialog} className="bk-gallery-dialog" aria-label={"Velg " + noun} onClose={() => setOpen(false)}>
        <div className="bk-gallery-heading"><h2>Velg {noun}</h2>
          <button type="button" className="bk-quiet" onClick={() => dialog.current?.close()}>Lukk</button>
        </div>
        {open && <Gallery files={files} value={value} choose={file => {
          onChange(file.url);
          dialog.current?.close();
        }} />}
        <a href="/admin/filer?vis=opplastinger" target="_blank" rel="noreferrer">Last opp ny fil ↗</a>
      </dialog>
      {value && (
        <button type="button" className="bk-quiet" onClick={() => onChange("")}>
          Fjern {label.toLowerCase()}
        </button>
      )}
      <details open={!!value && !selected}>
        <summary>Bruk filadresse</summary>
        <label>
          {label}adresse
          <input
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      </details>
      <a href="/admin/filer" target="_blank" rel="noreferrer">
        Åpne mediebiblioteket i ny fane ↗
      </a>
    </fieldset>
  );
}
