"use client";
import { useState, useRef, useMemo, useEffect } from "react";
import Link from "next/link";
import { pageLayouts, type ContentItem } from "../../../lib/types";
import {
  canDiscardDraft,
  canPublishDirectly,
  canonicalPath,
  needsAnotherPublisher,
  type Change,
  type Revision,
  type Role,
} from "../../../lib/cms/model";
import { editorDate, kindLabels, shownTime, statusLabels } from "../labels";
import {
  publishedAddressLocked,
  publicDestination,
  suggestedAddress,
} from "../../../lib/cms/addresses";
import { defaultPeople } from "../../../lib/people";
import { BodyField, MediaField, PeopleField } from "./fields";
import type { LibraryFile } from "../../../lib/cms/media-library";
import { useLocalDraft, type LocalDraft } from "./local-draft";
import { ContentHelp, PublishingHelp } from "./help";

const confirmations: Partial<Record<Change, string>> = {
  save: "Kladd lagret.",
  submit: "Sendt til godkjenning.",
  publish: "Publisert.",
  schedule: "Publisering planlagt.",
  withdraw: "Innholdet er avpublisert.",
  restore: "Versjonen er hentet som ny kladd.",
  return: "Sendt tilbake til skribenten.",
};
type Props = {
  actor: string;
  role: Role;
  item: ContentItem;
  seed?: ContentItem;
  history: Revision[];
  draftDiscarded: boolean;
  occupied: string[];
  library: LibraryFile[];
  section?: string;
  feedback?: string;
};
export default function EditorForm({
  actor,
  role,
  item,
  seed,
  history,
  draftDiscarded,
  occupied,
  library,
  section,
  feedback,
}: Props) {
  const [value, set] = useState(item),
    [reason, comment] = useState(""),
    [when, setWhen] = useState(""),
    [busy, wait] = useState(false),
    [error, notify] = useState("");
  const request = useRef<{ body: string; id: string } | null>(null);
  const head = history[0],
    version = head?.number ?? 0,
    stage = head?.stage ?? (seed ? "published" : "draft");
  const baseline = head
    ? head.publishedVersion === 0
      ? seed
      : history.find((r) => r.number === head.publishedVersion)?.item
    : seed;
  const editable = Object.keys(fieldNames) as (keyof typeof fieldNames)[];
  const changed = editable.filter(
    (k) => JSON.stringify(value[k]) !== JSON.stringify(item[k]),
  );
  const dirty = changed.length > 0 || item.kind !== value.kind;
  const displayStage = stage === "discarded" && baseline ? "published" : stage;
  const isNew = !version && !seed;
  const sermonOnly = role === "sermon-publisher";
  const showDirectPublish = canPublishDirectly({ id: actor, role }, value, history) &&
    (isNew || dirty || stage === "draft" || stage === "review");
  const lockedAddress =
    !!section || publishedAddressLocked(item.site, seed, history);
  const archive = seed?.kind === "sermon";
  const isHome = section === "forside",
    isMenu = section === "hovedmeny";
  const [manualPath, setManualPath] = useState(!isNew || !!section);
  const taken = useMemo(() => new Set(occupied), [occupied]);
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
  const isPeople =
    item.site === "kirke" && canonicalPath(item.path) === "/om-oss";
  const storageKey = [
    "bk-editor",
    item.site,
    actor,
    isNew ? "new-" + (section ?? item.kind) : item.id,
  ].join(":");
  function recover(saved: LocalDraft) {
    if (saved.version !== version) {
      const patch = Object.fromEntries(
        (saved.changed ?? [])
          .filter(
            (k) =>
              Object.hasOwn(fieldNames, k) && !(k === "path" && lockedAddress),
          )
          .map((k) => [k, saved.value[k]]),
      );
      set({ ...item, ...patch });
    } else {
      set({
        ...saved.value,
        id: isNew && !section ? saved.value.id : item.id,
        site: item.site,
      });
    }
    comment(saved.reason);
    setWhen(saved.when);
    setManualPath(saved.manualPath);
  }
  const local = useLocalDraft(
    storageKey,
    { value, reason, when, version, manualPath, changed },
    dirty || !!reason || !!when,
    recover,
  );
  const message =
    feedback && Object.hasOwn(confirmations, feedback)
      ? confirmations[feedback as Change]
      : undefined;
  function resetLocal() {
    if (!confirm("Vil du forkaste de ulagrede endringene i denne fanen?"))
      return;
    set(item);
    comment("");
    setWhen("");
    setManualPath(!isNew || !!section);
    notify("");
    local.reset();
  }
  function loadLatest() {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (!raw && dirty) throw new Error();
      if (isNew && raw) {
        sessionStorage.setItem(
          ["bk-editor", item.site, actor, value.id].join(":"),
          raw,
        );
        local.forget();
      }
    } catch {
      notify(
        "Kopier de ulagrede endringene før du laster siden på nytt. Nettleseren kunne ikke bevare den lokale kopien.",
      );
      return;
    }
    if (isNew)
      window.location.assign(
        "/admin/innhold?id=" + encodeURIComponent(value.id),
      );
    else window.location.reload();
  }
  function modify<K extends keyof ContentItem>(k: K, v: ContentItem[K]) {
    set((previous) => {
      const next = { ...previous, [k]: v };
      if (k === "kind" && next.kind !== "page") delete next.pageLayout;
      if (!manualPath && !lockedAddress && (k === "title" || k === "kind"))
        next.path = suggestedAddress(item.site, next.kind, next.title, taken);
      return next;
    });
  }
  async function act(action: Change, target?: number) {
    const includeValue =
      action === "save" ||
      ((action === "submit" || (action === "publish" && showDirectPublish)) && (dirty || isNew));
    if (!includeValue && action !== "discard" && dirty) {
      notify("Lagre kladden før du fortsetter.");
      return;
    }
    if (action === "withdraw" && !confirm("Vil du avpublisere innholdet nå?"))
      return;
    if (
      action === "discard" &&
      !confirm(
        (sermonOnly ? "Vil du forkaste kladden?" : "Forkaste kladden? Du kan hente den fra historikken.") +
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
      id: value.id,
      reason,
      ...(includeValue ? { value } : {}),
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
      local.forget();
      const editUrl = "/admin/innhold?id=" + encodeURIComponent(value.id);
      if (action === "discard") {
        const destination = baseline
          ? editUrl + "&forkastet=1"
          : "/admin?status=draft&forkastet=1";
        window.location.assign(destination);
      } else if (sermonOnly && action === "publish") {
        window.location.assign(publicDestination(value.path));
      } else {
        window.location.assign(
          editUrl + "&handling=" + action + "&v=" + result.number,
        );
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
      <Link onNavigate={local.guard} className="bk-back" href="/admin">
        ← Alt innhold
      </Link>
      <div className="bk-heading">
        <h1>
          {isHome
            ? "Rediger forsiden"
            : isMenu
              ? "Rediger hovedmenyen"
              : item.title ||
                {
                  page: "Ny side",
                  post: "Ny nyhet",
                  sermon: "Ny tale",
                  event: "Ny samling",
                }[value.kind]}
        </h1>
        <span className={"bk-status " + displayStage}>
          {statusLabels[displayStage]}
        </span>
      </div>
      <ContentHelp kind={value.kind} section={section} archive={archive} isPeople={isPeople} hasAudio={!!value.audio} />
      {head && (
        <a className="bk-jump" href={showDirectPublish ? "#publiser-na" : "#publisering"}>
          Til publisering ↓
        </a>
      )}
      {draftDiscarded && <p role="status">Kladden er forkastet.</p>}
      {message && (
        <p className="bk-notice" role="status">
          {message}{" "}
          {feedback === "publish" && (
            <a href={publicDestination(item.path)}>Se på nettstedet ↗</a>
          )}
        </p>
      )}
      {local.recovered && (
        <p className="bk-notice" role="status">
          Ulagrede endringer fra denne fanen er hentet tilbake.
        </p>
      )}
      {local.older && (
        <div className="bk-panel">
          <strong>Det finnes ulagret tekst fra en eldre versjon.</strong>
          <p>Sammenlign med den nyeste versjonen før du bruker teksten.</p>
          {(local.older.changed ?? [])
            .filter((k) => Object.hasOwn(fieldNames, k))
            .map((k) => (
              <details key={k} open>
                <summary>{fieldNames[k as keyof typeof fieldNames]}</summary>
                <p>Nyeste versjon</p>
                <pre>{display(k, item[k])}</pre>
                <p>Din lokale endring</p>
                <pre>{display(k, local.older!.value[k])}</pre>
              </details>
            ))}
          <button
            type="button"
            onClick={() => {
              recover(local.older!);
              local.clearOlder();
            }}
          >
            Bruk mine endrede felt
          </button>{" "}
          <button
            type="button"
            className="bk-secondary"
            onClick={local.clearOlder}
          >
            Behold nyeste versjon
          </button>
        </div>
      )}
      <div className="bk-columns" inert={!local.ready || !!local.older || busy}>
        <form
          className="bk-form"
          onSubmit={(e) => {
            e.preventDefault();
            const button = (e.nativeEvent as SubmitEvent)
              .submitter as HTMLButtonElement | null;
            const action = button?.value;
            void act(action === "publish" || action === "submit" ? action : "save");
          }}
        >
          {!section && isNew && !sermonOnly && (
            <label>
              Innholdstype
              <select
                value={value.kind}
                disabled={Boolean(version || seed)}
                onChange={(e) =>
                  modify("kind", e.target.value as ContentItem["kind"])
                }
              >
                {["post", "page", "sermon"].map((k) => (
                  <option key={k} value={k}>
                    {kindLabels[k]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!isMenu && (
            <label>
              Tittel (påkrevd)
              <input
                value={value.title}
                required
                maxLength={250}
                onChange={(e) => modify("title", e.target.value)}
              />
            </label>
          )}
          {!isMenu && (
            <label>
              <span id="summary-label">Ingress</span>
              <textarea
                rows={3}
                aria-labelledby="summary-label"
                aria-describedby="summary-hint"
                maxLength={2000}
                value={value.summary}
                onChange={(e) => modify("summary", e.target.value)}
              />
              <small id="summary-hint" className="bk-field-hint">Kort introduksjon til leseren. {value.summary.length} av 2 000 tegn.</small>
            </label>
          )}
          {!section && value.kind === "page" && (
            <label>
              <span id="page-layout-label">Sideoppsett</span>
              <select
                value={value.pageLayout ?? ""}
                aria-labelledby="page-layout-label"
                aria-describedby="page-layout-hint"
                onChange={(e) =>
                  modify("pageLayout", pageLayouts.find((layout) => layout === e.target.value))
                }
              >
                <option value="">Automatisk</option>
                {pageLayouts.map((layout) => (
                  <option key={layout} value={layout}>{pageLayoutLabels[layout]}</option>
                ))}
              </select>
              <small id="page-layout-hint" className="bk-field-hint">
                Automatisk gir leseside for vanlige sider og seksjonskort på Om oss. Seksjonskort bruker mellomtitlene i teksten.
              </small>
            </label>
          )}
          {!section && (
            <BodyField
              value={value.body}
              change={(v) => modify("body", v)}
              images={value.kind === "page" ? images : undefined}
            />
          )}
          {!section && (
            <label>
              Nettadresse
              <input
                aria-label="Nettadresse"
                aria-describedby="path-hint"
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={500}
                value={value.path}
                readOnly={lockedAddress}
                required
                onChange={(e) => {
                  setManualPath(!!e.target.value);
                  modify("path", e.target.value);
                }}
              />
              <small id="path-hint" className="bk-field-hint">
                {lockedAddress
                  ? "Publiserte adresser beholdes så gamle lenker virker."
                  : "Foreslås fra tittelen. Du kan endre adressen selv."}
              </small>
            </label>
          )}
          {!section && (value.kind !== "page" || !!value.date) && (
            <label>
              {value.kind === "post" ? "Nyhetsdato" : "Dato"}
              <input
                aria-label={value.kind === "post" ? "Nyhetsdato" : "Dato"}
                aria-describedby={archive || (value.kind === "post" && !value.date) ? "date-hint" : undefined}
                type={archive ? "text" : "date"}
                readOnly={archive}
                value={archive ? (value.date ?? "") : editorDate(value.date)}
                onChange={(e) => modify("date", e.target.value)}
              />
              {value.kind === "post" && !value.date && (
                <small id="date-hint" className="bk-field-hint">
                  Publiseringsdato settes automatisk. Velg en dato her for å
                  overstyre.
                </small>
              )}
              {archive && (
                <small id="date-hint" className="bk-field-hint">Opprinnelig dato beholdes for podkastabonnenter.</small>
              )}
            </label>
          )}
          {value.kind === "sermon" && (
            <>
              <label>
                Taler
                <input
                  maxLength={200}
                  value={value.speaker ?? ""}
                  onChange={(e) => modify("speaker", e.target.value)}
                />
              </label>
              {archive ? (
                <label>
                  Lydadresse
                  <input
                    aria-label="Lydadresse"
                    aria-describedby="audio-hint"
                    readOnly
                    value={value.audio ?? ""}
                  />
                  <small id="audio-hint" className="bk-field-hint">
                    Arkivopptakets lydadresse beholdes for podkastabonnenter.
                  </small>
                </label>
              ) : (
                <MediaField
                  label="Lyd"
                  value={value.audio}
                  files={files.filter((f) => f.type === "audio/mpeg")}
                  onChange={(v) => modify("audio", v)}
                />
              )}
            </>
          )}
          {!isMenu && !sermonOnly && (
            <MediaField
              label="Bilde"
              files={images}
              value={value.image}
              onChange={(v) => modify("image", v)}
            />
          )}
          {isPeople && (
            <PeopleField
              people={value.people ?? defaultPeople}
              images={images}
              change={(v) => modify("people", v)}
            />
          )}
          {!isHome && (
            <details
              className="bk-link-fields"
              open={isMenu || !!item.links?.length}
            >
              <summary>
                {isMenu ? "Menypunkter" : value.kind === "page" ? "Lenker på siden" : "Lenker under teksten"}
              </summary>
              <fieldset>
                <legend className="bk-sr">Lenker</legend>
                {value.links?.map((l, index) => (
                  <div className="bk-links" key={index}>
                    <label>
                      Lenketekst
                      <input
                        maxLength={200}
                        required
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
                        inputMode="url"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={2000}
                        required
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
                    {isMenu && index > 0 && (
                      <button
                        type="button"
                        className="bk-quiet"
                        onClick={() => {
                          const links = [...(value.links ?? [])];
                          [links[index - 1], links[index]] = [
                            links[index],
                            links[index - 1],
                          ];
                          modify("links", links);
                        }}
                      >
                        Flytt opp
                      </button>
                    )}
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
            </details>
          )}
          <div className="bk-controls">
            <button className={showDirectPublish ? "bk-secondary" : undefined} disabled={busy || (!isNew && !dirty && !reason)}>
              Lagre kladd
            </button>
            {showDirectPublish && (
              <button id="publiser-na" value="publish" disabled={busy}>
                Publiser nå
              </button>
            )}
            {(isNew || dirty) && (
              <button value="submit" className="bk-secondary" disabled={busy}>
                Send til godkjenning
              </button>
            )}
          </div>
          {(dirty || reason || when) && (
            <button type="button" className="bk-quiet" onClick={resetLocal}>
              Angre ulagrede endringer
            </button>
          )}
          <small aria-live="polite">
            {busy ? "Lagrer …" : dirty ? "Ulagrede endringer" : ""}
          </small>
          {error && (
            <p role="alert">
              {error}{" "}
              {error.includes("nyere") && (
                <button type="button" className="bk-quiet" onClick={loadLatest}>
                  Hent nyeste versjon
                </button>
              )}
            </p>
          )}
        </form>
        <aside className="bk-side" id="publisering">
          <h2>Publisering</h2>
          <PublishingHelp role={role} stage={stage} needsOther={!!needsOther} dirty={dirty} direct={showDirectPublish} />
          <p>
            {version
              ? "Versjon " + version
              : "Ingen redaksjonelle revisjoner ennå."}
          </p>
          {head && (
            <Link
              onNavigate={local.guard}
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
          {baseline && (
            <a href={publicDestination(baseline.path)}>
              Åpne publisert side ↗
            </a>
          )}
          <label>
            <span id="comment-label">Kommentar</span>
            <textarea
              rows={3}
              maxLength={1000}
              aria-labelledby="comment-label"
              aria-describedby="comment-hint"
              value={reason}
              onChange={(e) => comment(e.target.value)}
            />
            <small id="comment-hint" className="bk-field-hint">Kommentaren lagres i historikken.</small>
          </label>
          {head?.stage === "draft" && !dirty && (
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
          {(role === "publisher" || sermonOnly) && head?.stage === "review" && (
            <>
              {!showDirectPublish && (
                <button
                  disabled={busy || dirty || needsOther}
                  onClick={() => act("publish")}
                >
                  Godkjenn og publiser
                </button>
              )}
              {!sermonOnly && (
                <>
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
                    <small>{showDirectPublish
                      ? "Planlegging krever godkjenning fra en annen publiseringsansvarlig."
                      : "En annen person må godkjenne endringen din."}</small>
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
          {error && <p>{error}</p>}
        </aside>
      </div>
      {head && ["review", "draft", "scheduled"].includes(stage) && (
        <section className="bk-panel">
          <h2>Endringer fra publisert versjon</h2>
          {editable
            .filter(
              (k) =>
                JSON.stringify(baseline?.[k] ?? "") !==
                JSON.stringify(head.item[k] ?? ""),
            )
            .map((k) => (
              <details key={k}>
                <summary>{fieldNames[k]}</summary>
                <p>Publisert</p>
                <pre>{display(k, baseline?.[k])}</pre>
                <p>Forslag</p>
                <pre>{display(k, head.item[k])}</pre>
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
                    onNavigate={local.guard}
                    href={
                      "/admin/forhandsvisning?id=" +
                      encodeURIComponent(item.id) +
                      "&v=" +
                      r.number
                    }
                  >
                    Vis
                  </Link>
                  {!sermonOnly && r.number !== version && (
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
  pageLayout: "Sideoppsett",
  speaker: "Taler",
  audio: "Lyd",
  image: "Bilde",
  links: "Lenker",
  date: "Dato",
  people: "Personer",
};
const pageLayoutLabels = { reading: "Leseside", sections: "Seksjonskort" };
function display(field: keyof ContentItem, v: unknown) {
  if (field === "pageLayout")
    return v === "reading" || v === "sections" ? pageLayoutLabels[v] : "Automatisk";
  return Array.isArray(v)
    ? v
        .map((l) =>
          "group" in l
            ? [l.group, l.name, l.role, l.photo].filter(Boolean).join(" · ")
            : l.label + " — " + l.url,
        )
        .join("\n")
    : String(v ?? "—");
}
