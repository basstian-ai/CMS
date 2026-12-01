"use client";
import { useRef, useState } from "react";
import { Gallery } from "../filer/gallery";
import { safeUrl } from "../../../components/public/content";
import type { Person } from "../../../lib/types";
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
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={2000}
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

export function BodyField({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [link, setLink] = useState<{
    start: number;
    end: number;
    text: string;
    url: string;
  } | null>(null);
  function replace(start: number, end: number, text: string) {
    change(value.slice(0, start) + text + value.slice(end));
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(
        start + text.length,
        start + text.length,
      );
    });
  }
  function formatLines(prefix: string) {
    const field = input.current!;
    const start = value.slice(0, field.selectionStart).lastIndexOf("\n") + 1;
    const selectionEnd = Math.max(field.selectionStart, field.selectionEnd - 1);
    const after = value.indexOf("\n", selectionEnd);
    const end = after < 0 ? value.length : after;
    const lines = value.slice(start, end).split("\n");
    const remove = lines.every((line) => line.startsWith(prefix));
    replace(
      start,
      end,
      lines
        .map((line) => (remove ? line.slice(prefix.length) : prefix + line))
        .join("\n"),
    );
    setLink(null);
  }
  function openLink() {
    const { selectionStart: start, selectionEnd: end } = input.current!;
    setLink(
      link ? null : { start, end, text: value.slice(start, end), url: "" },
    );
  }
  function insertLink() {
    if (!link) return;
    const address = link.url
      .trim()
      .replaceAll("(", "%28")
      .replaceAll(")", "%29");
    replace(
      link.start,
      link.end,
      "[" + link.text.trim() + "](" + address + ")",
    );
    setLink(null);
  }
  return (
    <div className="bk-body-field">
      <label htmlFor="article-body">Tekst</label>
      <div className="bk-controls">
        <button
          type="button"
          className="bk-secondary"
          onClick={() => formatLines("## ")}
        >
          Mellomtittel
        </button>
        <button
          type="button"
          className="bk-secondary"
          onClick={() => formatLines("- ")}
        >
          Punktliste
        </button>
        <button
          type="button"
          className="bk-secondary"
          aria-expanded={link !== null}
          onClick={openLink}
        >
          Lenke i teksten
        </button>
      </div>
      {link && (
        <div className="bk-controls">
          <label>
            Tekst for lenken
            <input
              autoFocus={!link.text}
              value={link.text}
              onChange={(e) => setLink({ ...link, text: e.target.value })}
            />
          </label>
          <label>
            Lenkeadresse
            <input
              autoFocus={!!link.text}
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={link.url}
              onChange={(e) => setLink({ ...link, url: e.target.value })}
            />
          </label>
          <button
            type="button"
            disabled={
              !link.text.trim() ||
              /[\]\n]/.test(link.text) ||
              !safeUrl(link.url.trim()) ||
              /\s/.test(link.url.trim())
            }
            onClick={insertLink}
          >
            Sett inn lenke
          </button>
          <button
            type="button"
            className="bk-quiet"
            onClick={() => {
              setLink(null);
              input.current?.focus();
            }}
          >
            Avbryt
          </button>
        </div>
      )}
      <textarea
        maxLength={150000}
        id="article-body"
        rows={12}
        ref={input}
        value={value}
        onChange={(e) => {
          setLink(null);
          change(e.target.value);
        }}
      />
    </div>
  );
}

export function PeopleField({
  people,
  change,
  images,
}: {
  people: Person[];
  change: (v: Person[]) => void;
  images: LibraryFile[];
}) {
  function update(index: number, field: keyof Person, value: string) {
    change(people.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  }
  return (
    <fieldset id="personer">
      <legend>Personer</legend>
      {people.map((person, i) => (
        <details key={i}>
          <summary>{person.name || person.role || "Ny person"}</summary>
          <label>
            Navn
            <input
              maxLength={200}
              value={person.name}
              onChange={(e) => update(i, "name", e.target.value)}
            />
          </label>
          <label>
            Rolle
            <input
              required
              maxLength={250}
              value={person.role}
              onChange={(e) => update(i, "role", e.target.value)}
            />
          </label>
          <label>
            Gruppe
            <select
              value={person.group}
              onChange={(e) => update(i, "group", e.target.value)}
            >
              <option>Stab</option>
              <option>Lederteam</option>
            </select>
          </label>
          <MediaField
            label="Portrett"
            value={person.photo}
            files={images}
            onChange={(v) => update(i, "photo", v)}
          />
          <button
            type="button"
            className="bk-secondary"
            onClick={() => change(people.filter((_, n) => n !== i))}
          >
            Fjern person
          </button>
        </details>
      ))}
      <button
        type="button"
        className="bk-secondary"
        onClick={() =>
          change([...people, { name: "", role: "", group: "Stab" }])
        }
      >
        Legg til person
      </button>
    </fieldset>
  );
}
