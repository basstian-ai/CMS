"use client";
import { useRef, useState, useMemo } from "react";
import { Gallery } from "../filer/gallery";
import { publicImage, safeUrl } from "../../../components/public/content";
import { parseArticle } from "../../../lib/markdown";
import type { ContentItem, Person } from "../../../lib/types";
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
          Filadresse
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
  item, cards, value,
  change,
  images,
}: {
  item: ContentItem;
  cards: boolean;
  value: string;
  change: (v: string) => void;
  images?: LibraryFile[];
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [link, setLink] = useState<{
    start: number;
    end: number;
    text: string;
    url: string;
  } | null>(null);
  const [image, setImage] = useState<{
    position: number;
    alt: string;
    url: string;
  } | null>(null);
  const warnings = useMemo(() => parseArticle(item).warnings, [item]);
  function emphasize(marker: string) {
    const field = input.current!;
    const start = field.selectionStart;
    setLink(null);
    setImage(null);
    const selected = value.slice(start, field.selectionEnd) || "tekst";
    replace(start, field.selectionEnd, marker + selected + marker);
    requestAnimationFrame(() => field.setSelectionRange(start + marker.length, start + marker.length + selected.length));
  }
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
        .map((line) => (remove ? line.slice(prefix.length) : prefix + (prefix.startsWith("#") ? line.replace(/^#{1,6} /, "") : line)))
        .join("\n"),
    );
    setLink(null);
    setImage(null);
  }
  function openLink() {
    const { selectionStart: start, selectionEnd: end } = input.current!;
    setImage(null);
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
  function openImage() {
    const { selectionEnd } = input.current!;
    const nextLine = value.indexOf("\n", selectionEnd);
    const position = nextLine < 0 ? value.length : nextLine;
    setLink(null);
    setImage(image ? null : { position, alt: "", url: "" });
  }
  const imageAddress = image?.url.trim().replaceAll("(", "%28").replaceAll(")", "%29");
  function insertImage() {
    if (!image || !imageAddress) return;
    const { position, alt } = image;
    const newline = position > 0 && value[position - 1] !== "\n" ? "\n" : "";
    replace(position, position, newline + "![" + alt.trim() + "](" + imageAddress + ")");
    setImage(null);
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
          {cards ? "Nytt kort" : "Mellomtittel"}
        </button>
        <button type="button" className="bk-secondary" onClick={() => formatLines("### ")}>
          {cards ? "Underoverskrift i kortet" : "Underoverskrift"}
        </button>
        <button type="button" className="bk-secondary" onClick={() => emphasize("**")}>Fet</button>
        <button type="button" className="bk-secondary" onClick={() => emphasize("*")}>Kursiv</button>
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
        {images && (
          <button
            type="button"
            className="bk-secondary"
            aria-expanded={image !== null}
            onClick={openImage}
          >
            Bilde i teksten
          </button>
        )}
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
      {images && image && (
        <div className="bk-controls">
          <MediaField
            label="Bilde i teksten"
            files={images}
            value={image.url}
            onChange={(url) => setImage({ ...image, url })}
          />
          <label>
            <span id="inline-image-label">Alternativ tekst</span>
            <input
              maxLength={250}
              aria-labelledby="inline-image-label"
              aria-describedby="inline-image-hint"
              value={image.alt}
              onChange={(e) => setImage({ ...image, alt: e.target.value })}
            />
            <small id="inline-image-hint" className="bk-field-hint">Beskriv kort hva bildet viser.</small>
          </label>
          <button
            type="button"
            disabled={
              !image.alt.trim() ||
              /[\[\]]/.test(image.alt) ||
              !publicImage({ image: imageAddress }) ||
              /\s/.test(imageAddress ?? "")
            }
            onClick={insertImage}
          >
            Sett inn bilde
          </button>
          <button type="button" className="bk-quiet" onClick={() => {
            setImage(null);
            input.current?.focus();
          }}>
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
          setImage(null);
          change(e.target.value);
        }}
      />
      {warnings.length > 0 && <ul aria-label="Formateringsvarsler">
        {warnings.map(({ line, message }, i) => <li key={i}>Linje {line}: {message}</li>)}
      </ul>}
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
