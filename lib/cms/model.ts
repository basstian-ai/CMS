import { pageLayouts, type ContentItem, type Site } from "../types";

export type Role = "writer" | "publisher" | "sermon-publisher";
export type Actor = { id: string; role: Role; client?: string };
export type Change =
  | "save"
  | "discard"
  | "submit"
  | "return"
  | "publish"
  | "restore"
  | "withdraw"
  | "schedule";
export type Stage =
  "scheduled" | "draft" | "review" | "published" | "withdrawn" | "discarded";
export type Revision = {
  scheduledAt?: string;
  restored?: boolean;
  number: number;
  previous: number;
  item: ContentItem;
  actor: string;
  source: string;
  stage: Stage;
  date: string;
  reason: string;
  publishedVersion: number | null;
  reviewers: string[];
};
export type Audit = {
  id: string;
  version: number;
  actor: string;
  source: string;
  action: Change;
  date: string;
};
export class CmsError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const fail = (status: number, message: string): never => {
  throw new CmsError(status, message);
};
export function needsAnotherPublisher(revision: Revision, publisherId: string) {
  const ownSermonsAllowed = revision.item.site === "kirke"
    && revision.item.kind === "sermon"
    && revision.source === "cms";
  return !ownSermonsAllowed && revision.reviewers.includes(publisherId);
}
export const sectionPaths = new Set(["/forside", "/hovedmeny"]);

function contentSnapshot({ path, ...content }: ContentItem) {
  // A restoration can replace an obsolete address with the published address.
  return JSON.stringify(content);
}

export function canPublishDirectly(actor: Actor, item: ContentItem, history: Revision[]) {
  if (
    actor.role !== "publisher" || actor.client ||
    (item.kind !== "page" && item.kind !== "post") ||
    sectionPaths.has(canonicalPath(item.path)) ||
    history[0]?.stage === "scheduled"
  ) return false;

  const legacySnapshots = new Set<string>();
  for (const [index, revision] of history.entries()) {
    if (revision.stage === "published" ||
      (revision.stage === "discarded" && revision.publishedVersion !== null)) {
      // Older revisions did not record a restore. Check for copies of earlier proposals.
      return !legacySnapshots.size || !history.slice(index + 1).some(earlier =>
        earlier.stage !== "published" &&
        (earlier.restored || earlier.source !== "cms" || earlier.reviewers.some(id => id !== actor.id)) &&
        legacySnapshots.has(contentSnapshot(earlier.item)),
      );
    }
    if (revision.stage === "withdrawn" || revision.stage === "discarded") continue;
    // Saving or returning an assistant proposal changes its source on the head.
    if (revision.restored || revision.source !== "cms" || revision.reviewers.some(id => id !== actor.id))
      return false;
    if (revision.restored === undefined) legacySnapshots.add(contentSnapshot(revision.item));
  }
  return true;
}
export function isOwnNewSermon(revision: Revision, actorId: string) {
  return revision.item.site === "kirke" && revision.item.kind === "sermon" &&
    revision.source === "cms" && revision.actor === actorId &&
    revision.publishedVersion === null &&
    (revision.stage === "draft" || revision.stage === "review") &&
    revision.reviewers.length === 1 && revision.reviewers[0] === actorId;
}
export function canDiscardDraft(current: Revision | null | undefined, actor: Actor) {
  return current?.stage === "draft" && !actor.client &&
    (actor.role === "publisher" || current.actor === actor.id);
}
export function safeId(value: unknown): value is string {
  return typeof value === "string" && /^[\w.:-]{1,180}$/.test(value);
}
export function cleanText(
  value: unknown,
  max: number,
  label: string,
  required = false,
): string {
  if (
    typeof value !== "string" ||
    value.length > max ||
    (required && !value.trim())
  ) {
    return fail(422, "Kontroller feltet «" + label + "».");
  }
  return value.trim();
}
function publicUrl(
  input: unknown,
  label: string,
  link = false,
): string | undefined {
  if (!input) return undefined;
  const value = cleanText(input, 2000, label);
  if (
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !/[\\\s\x00-\x1f]/.test(value)
  )
    return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
    if (
      link &&
      ["mailto:", "tel:"].includes(url.protocol) &&
      !/[\r\n]/.test(value)
    )
      return value;
  } catch {
    /* Give the editor one actionable validation message. */
  }
  return fail(422, "Ugyldig adresse i «" + label + "».");
}
function parseTimestamp(text: unknown) {
  if (typeof text !== "string") return NaN;
  const isoDateTime = /^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
  const date = isoDateTime.exec(text)?.[1];
  if (!date) return NaN;
  const midnight = Date.parse(date);
  if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date)
    return NaN;
  return Date.parse(text);
}
function timestamp(value: unknown, label: string) {
  if (!value) return undefined;
  const text = cleanText(value, 64, label);
  if (!Number.isFinite(parseTimestamp(text)))
    fail(422, "Ugyldig dato i «" + label + "».");
  return text;
}
export function validateItem(
  site: Site,
  id: string,
  raw: Partial<ContentItem>,
  seed?: ContentItem,
): ContentItem {
  if (!safeId(id)) fail(422, "Ugyldig innholds-ID.");
  const kind = raw.kind;
  if (!kind || !["page", "post", "sermon"].includes(kind))
    return fail(422, "Arrangementer redigeres i Google Calendar.");
  const path = cleanText(raw.path, 500, "Nettadresse", true);
  if (
    !/^\/(?:[\p{L}\p{N}_~.%+-]+\/)*[\p{L}\p{N}_~.%+-]*$/u.test(path) ||
    /%(?:2e|2f|5c|00)|\.{2}|\/\./i.test(path) ||
    /^\/(?:admin|login|api|en|_next|images|robots\.txt|sitemap\.xml)(?:\/|$)/i.test(
      path,
    ) ||
    path === "/"
  )
    fail(422, "Velg en ledig innholdsadresse som begynner med /.");
  if (raw.links && (!Array.isArray(raw.links) || raw.links.length > 100))
    fail(422, "For mange lenker.");
  if (raw.pageLayout !== undefined &&
      (kind !== "page" || !pageLayouts.includes(raw.pageLayout)))
    fail(422, "Velg et gyldig sideoppsett.");
  if (raw.people !== undefined && (!Array.isArray(raw.people) || raw.people.length > 150 ||
      site !== "kirke" || canonicalPath(path) !== "/om-oss" || kind !== "page"))
    fail(422, "Kontroller personlisten på Om oss.");
  return {
    ...(raw.people && { people: raw.people.map(person => {
      if (!person || !["Stab", "Lederteam"].includes(person.group)) return fail(422, "Velg gruppe for personen.");
      return { group: person.group, name: cleanText(person.name, 200, "Navn"),
        role: cleanText(person.role, 250, "Rolle", true), photo: publicUrl(person.photo, "Portrett") };
    }) }),
    id,
    site,
    kind,
    path,
    title: cleanText(raw.title, 250, "Tittel", true),
    summary: cleanText(raw.summary ?? "", 2000, "Ingress"),
    body: cleanText(raw.body ?? "", 150000, "Tekst"),
    ...(raw.pageLayout && { pageLayout: raw.pageLayout }),
    date: timestamp(raw.date, "Dato"),
    end: timestamp(raw.end, "Slutt"),
    speaker: raw.speaker ? cleanText(raw.speaker, 200, "Taler") : undefined,
    image: publicUrl(raw.image, "Bilde"),
    audio: seed?.kind === "sermon" && seed.id === id && seed.site === site && raw.audio === seed.audio
      ? seed.audio : publicUrl(raw.audio, "Lyd"),
    links: raw.links?.map((l) => ({
      label: cleanText(l?.label, 200, "Lenketekst", true),
      url:
        publicUrl(l?.url, "Lenke", true) ??
        fail(422, "Lenken mangler adresse."),
    })),
  };
}
export function canonicalPath(path: string) {
  try { path = decodeURI(path); } catch { /* Invalid encodings are rejected at save. */ }
  return path.replace(/\/+$/, "").toLowerCase().normalize("NFC");
}
export function nextRevision(args: {
  history: Revision[];
  seed?: ContentItem;
  actor: Actor;
  action: Change;
  expected: number;
  value?: ContentItem;
  historical?: ContentItem;
  publishedItem?: ContentItem;
  reason?: string;
  scheduledAt?: string;
}): Revision {
  const { history, seed, actor, action, expected } = args;
  const current = history.at(0);
  if ((current?.number ?? 0) !== expected)
    fail(
      409,
      "Noen har lagret en nyere versjon. Les endringene før du lagrer på nytt.",
    );
  if (actor.client && action !== "save")
    fail(403, "Assistenten kan bare foreslå en endring.");
  if (actor.role === "sermon-publisher") {
    const item = args.value ?? current?.item;
    if (actor.client || seed || (current && !isOwnNewSermon(current, actor.id)) ||
      item?.site !== "kirke" || item.kind !== "sermon" ||
      !/^\/taler\/[^/]+$/.test(canonicalPath(item.path)) ||
      !["save", "submit", "discard", "publish"].includes(action))
      fail(403, "Tilgangen gjelder egne, nye taler.");
  }
  let item = current?.item ?? seed;
  let published = current ? current.publishedVersion : seed ? 0 : null;
  let reviewers = [...(current?.reviewers ?? [])];
  let scheduledAt: string | undefined;
  let stage: Stage;
  if (action === "save" || action === "restore" || (action === "submit" && args.value)) {
    if (action === "restore" && !args.historical)
      fail(404, "Versjonen finnes ikke.");
    item = action === "restore" ? args.historical : args.value;
    if (!item) return fail(422, "Forslaget mangler innhold.");
    if (current?.stage !== "draft" && current?.stage !== "review")
      reviewers = [];
    reviewers = [...new Set([...reviewers, actor.id])];
    stage = actor.client || action === "submit" ? "review" : "draft";
  } else if (action === "discard") {
    if (!current || current.stage !== "draft")
      return fail(409, "Bare en lagret kladd kan forkastes.");
    if (!canDiscardDraft(current, actor))
      return fail(403, "Bare den som lagret kladden eller en publiseringsansvarlig kan forkaste den.");
    if (published !== null) {
      if (!args.publishedItem) return fail(409, "Den publiserte versjonen kunne ikke finnes.");
      item = args.publishedItem;
    }
    reviewers = [];
    stage = "discarded";
  } else if (action === "submit") {
    if (current?.stage !== "draft")
      fail(409, "Bare en lagret kladd kan sendes inn.");
    stage = "review";
  } else {
    if (actor.role !== "publisher" && actor.role !== "sermon-publisher")
      fail(403, "Publiseringsrettighet kreves.");
    if (action === "withdraw") {
      if (published === null) fail(409, "Innholdet er allerede avpublisert.");
      published = null;
      stage = "withdrawn";
    } else {
      const proposed = args.value ?? item;
      const direct = action === "publish" && proposed &&
        (args.value || current?.stage === "draft" || current?.stage === "review") &&
        canPublishDirectly(actor, proposed, history);
      if (action === "publish" && args.value && !direct)
        fail(403, "Endringene må sendes til godkjenning før publisering.");
      if (direct) {
        item = proposed;
        reviewers = [actor.id];
      } else if (current?.stage === "scheduled" && action === "publish") {
        if (
          actor.id !== current.actor ||
          !current.scheduledAt ||
          Date.parse(current.scheduledAt) > Date.now()
        )
          fail(409, "Den planlagte publiseringen er ikke forfalt.");
      } else if (
        current?.stage !== "review" &&
        !(current?.stage === "scheduled" && action === "return")
      )
        fail(409, "Forslaget må først sendes til godkjenning.");
      if (action === "return") {
        stage = "draft";
      } else if (action === "publish" || action === "schedule") {
        if (!direct && current && needsAnotherPublisher(current, actor.id))
          fail(403, "En annen person må godkjenne denne revisjonen.");
        if (item?.kind === "sermon" && !item.audio)
          fail(422, "Talen må ha en lydadresse.");
        if (action === "schedule") {
          const instant = parseTimestamp(args.scheduledAt);
          if (!Number.isFinite(instant) || instant <= Date.now())
            fail(422, "Velg et tidspunkt frem i tid.");
          scheduledAt = new Date(instant).toISOString();
          stage = "scheduled";
        } else {
          stage = "published";
          published = expected + 1;
          if (item?.kind === "post" && !item.date) item = { ...item, date: new Date().toISOString() };
        }
      } else return fail(422, "Ukjent handling.");
    }
  }
  if (!item) return fail(404, "Innholdet finnes ikke.");
  return {
    scheduledAt,
    restored: action === "restore",
    number: expected + 1,
    previous: expected,
    item,
    stage,
    publishedVersion: published,
    reviewers,
    actor: actor.id,
    source: actor.client ?? "cms",
    date: new Date().toISOString(),
    reason: cleanText(args.reason ?? "", 1000, "Kommentar"),
  };
}
