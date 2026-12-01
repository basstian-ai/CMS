"use client";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import type { ContentItem } from "../../../lib/types";
import {
  canDiscardDraft,
  needsAnotherPublisher,
  type Change,
  type Revision,
  type Role,
} from "../../../lib/cms/model";
import { kindLabels, shownTime, statusLabels } from "../labels";
import { MediaField } from "./fields";
import type { LibraryFile } from "../../../lib/cms/media-library";
type Props = {
  library: LibraryFile[];
  actor: string;
  role: Role;
  item: ContentItem;
  seed?: ContentItem;
  history: Revision[];
  draftDiscarded: boolean;
};
export default function EditorForm({
  library,
  actor,
  role,
  item,
  seed,
  history,
  draftDiscarded,
}: Props) {
  const [value, set] = useState(item),
    [reason, comment] = useState(""),
    [when, setWhen] = useState(""),
    [busy, wait] = useState(false),
    [error, notify] = useState("");
  const [files, setFiles] = useState(library);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/editor/filer", {
          cache: "no-store",
        });
        if (response.ok) {
          const current: LibraryFile[] = await response.json();
          if (active) setFiles(current);
        }
      } catch {
        /* The current file list is still usable offline. */
      }
    }
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const images = files.filter((f) => f.type.startsWith("image/"));
  const request = useRef<{ body: string; id: string } | null>(null);
  const head = history[0],
    version = head?.number ?? 0,
    stage = head?.stage ?? (seed ? "published" : "draft");
  const baseline = head
    ? head.publishedVersion === 0
      ? seed
      : history.find((r) => r.number === head.publishedVersion)?.item
    : seed;
  const dirty = JSON.stringify(value) !== JSON.stringify(item);
  const displayStage = stage === "discarded" && baseline ? "published" : stage;
  function modify(k: keyof ContentItem, v: unknown) {
    set({ ...value, [k]: v });
  }
  async function act(action: Change, target?: number) {
    if (action !== "save" && action !== "discard" && dirty) {
      notify("Lagre kladden før du fortsetter.");
      return;
    }
    if (action === "withdraw" && !confirm("Vil du avpublisere innholdet nå?"))
      return;
    if (
      action === "discard" &&
      !confirm(
        "Forkaste kladden? Du kan hente den fra historikken." +
          (dirty ? " Ulagrede endringer går tapt." : ""),
      )
    )
      return;
    if (
      action === "schedule" &&
      (!when || !Number.isFinite(new Date(when).getTime()))
    ) {
      notify("Velg et tidspunkt.");
      return;
    }
    const body = JSON.stringify({
      action,
      scheduledAt:
        action === "schedule" ? new Date(when).toISOString() : undefined,
      expected: version,
      id: item.id,
      reason,
      ...(action === "save" ? { value } : {}),
      target,
    });
    if (request.current?.body !== body)
      request.current = { body, id: crypto.randomUUID() };
    wait(true);
    notify("");
    try {
      const r = await fetch("/api/editor/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...JSON.parse(body),
          requestId: request.current.id,
        }),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error);
      const editUrl = "/admin/innhold?id=" + encodeURIComponent(item.id);
      if (action === "discard") {
        const destination = baseline
          ? editUrl + "&forkastet=1"
          : "/admin?status=draft&forkastet=1";
        window.location.assign(destination);
      } else {
        window.location.assign(editUrl + "&lagret=1");
      }
    } catch (e) {
      notify(
        e instanceof Error ? e.message : "Handlingen kunne ikke fullføres.",
      );
    } finally {
      wait(false);
    }
  }
  const needsOther = head && needsAnotherPublisher(head, actor);
  return (
    <>
      <Link className="bk-back" href="/admin">
        ← Alt innhold
      </Link>
      <div className="bk-heading">
        <h1>{item.title || "Opprett innhold"}</h1>
        <span className={"bk-status " + displayStage}>{statusLabels[displayStage]}</span>
      </div>
      {draftDiscarded && <p role="status">Kladden er forkastet.</p>}
      <div className="bk-columns">
        <form
          className="bk-form"
          onSubmit={(e) => {
            e.preventDefault();
            void act("save");
          }}
        >
          <label>
            Innholdstype
            <select
              value={value.kind}
              disabled={Boolean(version || seed)}
              onChange={(e) => modify("kind", e.target.value)}
            >
              {["post", "page", "sermon"].map((k) => (
                <option key={k} value={k}>
                  {kindLabels[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tittel
            <input
              value={value.title}
              required
              maxLength={250}
              onChange={(e) => modify("title", e.target.value)}
            />
          </label>
          <label>
            Nettadresse
            <input
              value={value.path}
              readOnly={Boolean(
                seed || history.some((h) => h.stage === "published"),
              )}
              required
              onChange={(e) => modify("path", e.target.value)}
              placeholder="/nyheter/sommerfest/"
            />
          </label>
          <label>
            Ingress
            <textarea
              rows={3}
              value={value.summary}
              onChange={(e) => modify("summary", e.target.value)}
            />
          </label>
          <label>
            Tekst
            <textarea
              rows={14}
              value={value.body}
              onChange={(e) => modify("body", e.target.value)}
            />
          </label>
          <label>
            Dato
            <input
              placeholder="ÅÅÅÅ-MM-DD"
              value={value.date ?? ""}
              onChange={(e) => modify("date", e.target.value)}
            />
          </label>
          {value.kind === "sermon" && (
            <>
              <label>
                Taler
                <input
                  value={value.speaker ?? ""}
                  onChange={(e) => modify("speaker", e.target.value)}
                />
              </label>
              <MediaField label="Lyd" value={value.audio}
                files={files.filter(file => file.type === "audio/mpeg")}
                onChange={url => modify("audio", url)} />
            </>
          )}
          <MediaField label="Bilde" value={value.image} files={images}
            onChange={url => modify("image", url)} />
          <fieldset>
            <legend>Lenker</legend>
            {value.links?.map((l, index) => (
              <div className="bk-links" key={index}>
                <label>
                  Lenketekst
                  <input
                    value={l.label}
                    onChange={(e) =>
                      modify(
                        "links",
                        value.links?.map((x, i) =>
                          i === index ? { ...x, label: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Adresse
                  <input
                    value={l.url}
                    onChange={(e) =>
                      modify(
                        "links",
                        value.links?.map((x, i) =>
                          i === index ? { ...x, url: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </label>
                <button
                  type="button"
                  className="bk-secondary"
                  onClick={() =>
                    modify(
                      "links",
                      value.links?.filter((_, i) => i !== index),
                    )
                  }
                >
                  Fjern
                </button>
              </div>
            ))}
            <button
              type="button"
              className="bk-secondary"
              onClick={() =>
                modify("links", [
                  ...(value.links ?? []),
                  { label: "", url: "" },
                ])
              }
            >
              Legg til lenke
            </button>
          </fieldset>
          <button disabled={busy}>Lagre kladd</button>
        </form>
        <aside className="bk-side">
          <h2>Publisering</h2>
          <p>
            {version
              ? "Versjon " + version
              : "Ingen redaksjonelle revisjoner ennå."}
          </p>
          {head && (
            <Link
              href={
                "/admin/forhandsvisning?id=" +
                encodeURIComponent(item.id) +
                "&v=" +
                version
              }
            >
              Forhåndsvis versjon {version} ↗
            </Link>
          )}
          {baseline && <a href={baseline.path}>Åpne publisert side ↗</a>}
          <label>
            Kommentar
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => comment(e.target.value)}
              placeholder="Til den som gjennomgår endringen"
            />
          </label>
          {head?.stage === "draft" && (
            <button disabled={busy || dirty} onClick={() => act("submit")}>
              Send til godkjenning
            </button>
          )}
          {canDiscardDraft(head, { id: actor, role }) && (
            <button
              type="button"
              className="bk-secondary"
              disabled={busy}
              onClick={() => act("discard")}
            >
              Forkast kladd
            </button>
          )}
          {role === "publisher" && head?.stage === "review" && (
            <>
              <button
                disabled={busy || dirty || needsOther}
                onClick={() => act("publish")}
              >
                Godkjenn og publiser
              </button>
              <label>
                Publiser senere (lokal tid i nettleseren)
                <input
                  type="datetime-local"
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                />
              </label>
              <button
                className="bk-secondary"
                disabled={busy || dirty || needsOther || !when}
                onClick={() => act("schedule")}
              >
                Godkjenn og planlegg
              </button>
              {needsOther && (
                <small>En annen person må godkjenne endringen din.</small>
              )}
              <button
                className="bk-secondary"
                disabled={busy || dirty}
                onClick={() => act("return")}
              >
                Returner til skribent
              </button>
            </>
          )}
          {stage === "scheduled" && (
            <>
              <p>
                Planlagt {head?.scheduledAt && shownTime(head.scheduledAt)}{" "}
                (Oslo).
              </p>
              {role === "publisher" && (
                <button
                  className="bk-secondary"
                  disabled={busy || dirty}
                  onClick={() => act("return")}
                >
                  Stopp planlegging
                </button>
              )}
            </>
          )}
          {role === "publisher" && baseline && (
            <button
              className="bk-secondary"
              disabled={busy || dirty}
              onClick={() => act("withdraw")}
            >
              Avpubliser
            </button>
          )}
          <p aria-live="polite">
            {busy ? "Lagrer …" : dirty ? "Du har ulagrede endringer." : ""}
          </p>
          <p role="alert">{error}</p>
        </aside>
      </div>
      {head && stage !== "discarded" && (
        <section className="bk-panel">
          <h2>Endringer fra publisert versjon</h2>
          {(
            [
              "title",
              "path",
              "summary",
              "body",
              "speaker",
              "audio",
              "image",
              "links",
              "date",
            ] as const
          )
            .filter(
              (k) =>
                JSON.stringify(baseline?.[k] ?? "") !==
                JSON.stringify(head.item[k] ?? ""),
            )
            .map((k) => (
              <details key={k}>
                <summary>{fieldNames[k]}</summary>
                <p>Publisert</p>
                <pre>{display(baseline?.[k])}</pre>
                <p>Forslag</p>
                <pre>{display(head.item[k])}</pre>
              </details>
            ))}
        </section>
      )}
      {history.length > 0 && (
        <section className="bk-panel">
          <h2>Historikk</h2>
          <ol>
            {history.map((r) => (
              <li key={r.number}>
                <strong>
                  V{r.number} · {statusLabels[r.stage]}
                </strong>{" "}
                {shownTime(r.date)} · {r.actor} ({r.source}){" "}
                {r.reason && <p>{r.reason}</p>}
                <div className="bk-controls">
                  <Link
                    href={
                      "/admin/forhandsvisning?id=" +
                      encodeURIComponent(item.id) +
                      "&v=" +
                      r.number
                    }
                  >
                    Vis
                  </Link>
                  {r.number !== version && (
                    <button
                      className="bk-quiet"
                      disabled={busy || dirty}
                      onClick={() => act("restore", r.number)}
                    >
                      Bruk som ny kladd
                    </button>
                  )}
                </div>
              </li>
            ))}
            {seed && (
              <li>
                V0 · Importert original{" "}
                <button
                  className="bk-quiet"
                  disabled={busy || dirty}
                  onClick={() => act("restore", 0)}
                >
                  Bruk som ny kladd
                </button>
              </li>
            )}
          </ol>
        </section>
      )}
    </>
  );
}
const fieldNames = {
  title: "Tittel",
  path: "Adresse",
  summary: "Ingress",
  body: "Tekst",
  speaker: "Taler",
  audio: "Lyd",
  image: "Bilde",
  links: "Lenker",
  date: "Dato",
};
function display(v: unknown) {
  return Array.isArray(v)
    ? v.map((l) => l.label + " — " + l.url).join("\n")
    : String(v ?? "—");
}
