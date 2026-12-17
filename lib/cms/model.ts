import { pageLayouts, type ContentItem, type Site } from "../types";

export type Role = "writer" | "publisher" | "sermon-publisher";
export type Actor = {
  id: string;
  role: Role;
  client?: string;
  publishNews?: boolean;
  editNews?: boolean;
  publishPages?: boolean;
  publishMenu?: boolean;
  withdrawContent?: boolean;
};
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
export const sectionPaths = new Set(["/forside", "/hovedmeny"]);

export function canPublishDirectly(actor: Actor, history: Revision[]) {
  return actor.role === "publisher" && !actor.client && history[0]?.stage !== "scheduled";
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
function validateLinks(links: ContentItem["links"]) {
  if (links == null) return undefined;
  if (!Array.isArray(links) || links.length > 100)
    return fail(422, "Kontroller lenkelisten. Den kan ha opptil 100 lenker.");
  return links.map((link) => ({
    label: cleanText(link?.label, 200, "Lenketekst", true),
    url: publicUrl(link?.url, "Lenke", true) ?? fail(422, "Lenken mangler adresse."),
  }));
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
  if ((raw.flyoutLinks !== undefined || raw.hideMainMenu !== undefined) &&
      (kind !== "page" || path.replace(/\/+$/, "") !== "/hovedmeny"))
    fail(422, "Hovedmenyen og hamburgermenyen må redigeres under Hovedmeny.");
  if (raw.hideMainMenu !== undefined && typeof raw.hideMainMenu !== "boolean")
    fail(422, "Kontroller innstillingen for toppmenyen.");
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
    links: validateLinks(raw.links),
    ...(raw.flyoutLinks !== undefined && { flyoutLinks: validateLinks(raw.flyoutLinks) }),
    ...(raw.hideMainMenu && !raw.links?.length && { hideMainMenu: true }),
  };
}
export function canonicalPath(path: string) {
  try { path = decodeURI(path); } catch { /* Invalid encodings are rejected at save. */ }
  return path.replace(/\/+$/, "").toLowerCase().normalize("NFC");
}
export function assistantCanWithdraw(item: ContentItem) {
  return item.kind === "post" || (item.kind === "page" && !sectionPaths.has(canonicalPath(item.path)));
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
  const assistantPublication = Boolean(actor.client && action === "publish" &&
    (actor.publishNews || actor.editNews || actor.publishPages || actor.publishMenu));
  const assistantWithdrawal = Boolean(actor.client && action === "withdraw" && actor.withdrawContent);
  if (actor.client && action !== "save" && !assistantPublication && !assistantWithdrawal)
    fail(403, "Assistenten kan bare foreslå en endring.");
  if (assistantWithdrawal) {
    const item = current?.item ?? seed;
    if (!item || !assistantCanWithdraw(item) || args.value)
      fail(403, "Assistenten kan avpublisere sider og nyheter på nettstedet.");
    if (current && ["draft", "review", "scheduled"].includes(current.stage))
      fail(409, "Det finnes en annen redaksjonell endring. Gjennomgå den før avpublisering.");
  }
  if (assistantPublication) {
    const existing = current?.item ?? seed;
    const item = args.value ?? existing;
    if (!item) return fail(422, "Oppgi innholdet som skal publiseres.");
    const path = canonicalPath(item.path);
    const ownProposal = current?.stage === "review" &&
      current.actor === actor.id && current.source === actor.client &&
      current.reviewers.length === 1 && current.reviewers[0] === actor.id;
    const publicHead = !current || current.stage === "published" ||
      (current.stage === "discarded" && current.publishedVersion !== null);
    if (actor.editNews) {
      if (!existing || existing.kind !== "post" || item.kind !== "post" ||
          !args.value || item.path !== existing.path)
        fail(403, "Tilkoblingen kan bare rette publiserte nyheter.");
      if (!publicHead || current?.publishedVersion === null)
        fail(409, "Nyheten er avpublisert eller har en annen redaksjonell endring.");
    } else if (item.kind === "post") {
      if (!actor.publishNews || seed || !/^\/nyheter\/[^/]+$/.test(path) ||
          (current ? args.value || !ownProposal || current.publishedVersion !== null : !args.value))
        fail(403, "Assistenten kan bare publisere nye nyheter på nettstedet.");
    } else {
      const editingMenu = path === "/hovedmeny";
      if (item.kind !== "page" || (existing && existing.kind !== "page") ||
          (editingMenu ? !actor.publishMenu : !actor.publishPages || sectionPaths.has(path)) ||
          (existing && sectionPaths.has(canonicalPath(existing.path)) && !editingMenu))
        fail(403, "Tilkoblingen har ikke tilgang til å publisere dette innholdet.");
      const menuPending = current?.stage === "draft" || current?.stage === "review" ||
        current?.stage === "scheduled";
      if (editingMenu ? menuPending : !publicHead && !ownProposal)
        fail(409, "Det finnes en annen redaksjonell endring. Gjennomgå den før publisering.");
      if (!args.value && !ownProposal)
        fail(422, "Oppgi endringene som skal publiseres.");
    }
  }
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
    if (!assistantPublication && !assistantWithdrawal && actor.role !== "publisher" && actor.role !== "sermon-publisher")
      fail(403, "Publiseringsrettighet kreves.");
    if (action === "withdraw") {
      if (published === null) fail(409, "Innholdet er allerede avpublisert.");
      published = null;
      stage = "withdrawn";
    } else {
      const proposed = args.value ?? item;
      const direct = action === "publish" && proposed &&
        (args.value || current?.stage === "draft" || current?.stage === "review") &&
        (assistantPublication || canPublishDirectly(actor, history));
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
