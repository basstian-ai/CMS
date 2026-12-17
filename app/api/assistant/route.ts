import { builtin } from "../../../lib/cms/oauth-local";
import { sameOrigin } from "../../../lib/origin";
import { createHash } from "node:crypto";
import { getSite, publicOrigin } from "../../../lib/site";
import { getBaseContent } from "../../../lib/base-content";
import { assistant, type Editor } from "../../../lib/cms/auth";
import { limit } from "../../../lib/cms/persistence";
import { analyticsPresets, defaultAnalyticsPreset, getAnalyticsPeriod, getSiteAnalytics } from "../../../lib/cms/analytics";
import {
  changeContent,
  getHeads,
  getPublishedItems,
  getRevisions,
} from "../../../lib/cms/store";
import { assistantCanWithdraw, canonicalPath, CmsError, fail, safeId, sectionPaths } from "../../../lib/cms/model";
import { json, readObject, errorResponse } from "../../../lib/cms/http";
import { oauthConfig } from "../../../lib/cms/oauth";
import { pageLayouts, type ContentItem } from "../../../lib/types";
import { publicDestination, sectionContent } from "../../../lib/cms/addresses";
import { hideRetiredMedia } from "../../../lib/media";
import { formatReport, usesSectionCards } from "../../../lib/markdown";
import { menuFor } from "../../../components/public/content";
const strings = { type: "string" },
  number = { type: "integer", minimum: 0 };
function tool(
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
) {
  return {
    name,
    description,
    inputSchema: {
      type: "object",
      properties,
      required,
      additionalProperties: false,
    },
  };
}
const markdownBody = {
  type: "string", maxLength: 150000,
  description: "Markdown: ## PaCE Teams starter et kort i seksjonsoppsett. ### Media-teamet er en underoverskrift i samme kort. Bruk H2–H6, **fet**, *kursiv*, lister, > sitat og [tekst](adresse). Sider støtter også ![alternativ tekst](bildeadresse). Bruk check_format for å kontrollere utkastet før publisering.",
};
const articleFields = {
  title: strings,
  path: strings,
  summary: strings,
  body: markdownBody,
  date: strings,
  image: strings,
  links: {
    type: "array",
    items: {
      type: "object",
      properties: { url: strings, label: strings },
      required: ["url", "label"],
    },
  },
};
const pageFields = {
  title: strings,
  path: strings,
  summary: strings,
  body: markdownBody,
  image: strings,
  pageLayout: { enum: pageLayouts },
  links: articleFields.links,
};
const tools = [
  {
    ...tool("check_format", "Kontroller utkast uten å lagre. Returnerer seksjoner med underoverskrifter og formateringsvarsler med linjenummer. Send gjeldende sti og sideoppsett for riktig kortvisning.", {
      body: markdownBody, pageLayout: { enum: pageLayouts }, path: strings, title: strings, summary: strings,
      kind: { enum: ["page", "post", "sermon"] },
    }, ["body"]),
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  tool(
    "search_content",
    "Søk i publisert innhold som er tilgjengelig for denne tilkoblingen. Søk på tittel eller nettadresse.",
    { query: strings },
  ),
  tool(
    "get_content",
    "Hent publisert innhold og revisjon før du foreslår eller publiserer endringer.",
    { id: strings },
    ["id"],
  ),
  tool(
    "propose_change",
    "Opprett et forslag til menneskelig godkjenning. requestId gjenbrukes ved nytt forsøk. Behold tidligere felter som skal være med.",
    {
      id: strings,
      baseRevision: number,
      requestId: strings,
      reason: strings,
      item: {
        type: "object",
        properties: {
          kind: { enum: ["page", "post", "sermon"] },
          ...articleFields,
          pageLayout: { enum: pageLayouts },
          speaker: strings,
          audio: strings,
        },
        required: ["kind", "title", "path", "summary", "body"],
        additionalProperties: false,
      },
    },
    ["baseRevision", "requestId", "reason", "item"],
  ),
  tool(
    "get_status",
    "Vis status for eget forslag og den innloggingsbeskyttede forhåndsvisningen.",
    { id: strings, revision: number },
    ["id", "revision"],
  ),
];

const analyticsTool = {
  ...tool(
    "get_analytics",
    "Hent besøkende, sidevisninger og de fem mest viste sidene for hele nettstedet. For Bykirken får du også antall taleavspillinger i nettspilleren. Perioder på 7 og 30 dager inkluderer dagstall og tall fra foregående periode når de finnes. Besøkende telles på nytt hver dag. JSON-verdien null betyr at målingen mangler.",
    {
      period: {
        type: ["string", "null"],
        description: `Velg ${Object.keys(analyticsPresets).join(", ")} eller en dato (ÅÅÅÅ-MM-DD) til og med i dag. Enkeltdager følger norsk tid, lengre perioder dekker hele UTC-døgn.`,
        default: defaultAnalyticsPreset,
      },
    },
  ),
  annotations: { readOnlyHint: true, openWorldHint: true },
};

const publishNewsTool = {
  ...tool(
    "publish_news",
    "Publiser en ny nyhet på dette nettstedet med en gang. Bruk bare når brukeren uttrykkelig ber om å publisere. Oppgi enten item med stien /nyheter/<navn>, eller id og baseRevision for ditt eget uendrede forslag til en ny nyhet. Gjenbruk requestId ved nytt forsøk.",
    {
      id: strings,
      baseRevision: { type: "integer", minimum: 1 },
      requestId: strings,
      reason: strings,
      item: {
        type: "object",
        properties: articleFields,
        required: ["title", "path", "summary", "body"],
        additionalProperties: false,
      },
    },
    ["requestId", "reason"],
  ),
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  },
};

const newsTextFields = { title: strings, summary: strings, body: markdownBody };
const updateNewsTool = {
  ...tool(
    "update_news",
    "Rett en publisert nyhet når brukeren uttrykkelig ber om publisering. Hent id og baseRevision med get_content. Send bare endrede felt i item, med hele teksten for hvert felt. Gjenbruk requestId ved nytt forsøk.",
    {
      id: strings,
      baseRevision: number,
      requestId: strings,
      reason: strings,
      item: { type: "object", properties: newsTextFields, minProperties: 1, additionalProperties: false },
    },
    ["id", "baseRevision", "item", "requestId", "reason"],
  ),
  annotations: { ...publishNewsTool.annotations, destructiveHint: true },
};

const publishPageTool = {
  ...tool(
    "publish_page",
    "Publiser en ny side, oppdater en publisert side eller publiser ditt eget forslag på dette nettstedet. Bruk bare når brukeren uttrykkelig ber om publisering. For en ny side oppgir du item med tittel, sti og innhold. For en eksisterende side bruker du id og baseRevision fra get_content eller get_status og sender bare feltene du vil endre i item. Utelat item for å publisere eget forslag uendret. Gjenbruk requestId ved nytt forsøk.",
    {
      id: strings,
      baseRevision: number,
      requestId: strings,
      reason: strings,
      item: {
        type: "object",
        properties: pageFields,
        additionalProperties: false,
      },
    },
    ["requestId", "reason"],
  ),
  annotations: { ...publishNewsTool.annotations, destructiveHint: true },
};
const unpublishTool = {
  ...tool(
    "unpublish_content",
    "Avpubliser en eksisterende side eller nyhet på dette nettstedet. Bruk bare når brukeren uttrykkelig ber om avpublisering. Hent ID og grunnrevisjon med search_content og get_content. Avpublisering beholder CMS-historikken. Menypunkter må fjernes separat når brukeren ber om det. Gjenbruk requestId ved nytt forsøk.",
    { id: strings, baseRevision: number, requestId: strings, reason: strings },
    ["id", "baseRevision", "requestId", "reason"],
  ),
  annotations: { ...publishNewsTool.annotations, destructiveHint: true },
};

const menuTools = [
  {
    ...tool(
      "get_menu",
      "Hent nettstedets publiserte hovedmeny og hamburgermeny i gjeldende rekkefølge, med ID og grunnrevisjon.",
      {},
    ),
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    ...tool(
      "publish_menu",
      "Publiser endringer i menyen på dette nettstedet. Bruk bare når brukeren uttrykkelig ber om å endre menyen. Bruk get_menu først. Oppgi links for hovedmenyen eller flyoutLinks for hamburgermenyen. For hver meny du endrer sender du hele listen i ønsket rekkefølge. Behold punktene brukeren ikke ba om å endre. For å plassere en side sist i hamburgermenyen, legg den sist i flyoutLinks. Gjenbruk requestId ved nytt forsøk.",
      {
        id: strings,
        baseRevision: number,
        requestId: strings,
        reason: strings,
        links: articleFields.links,
        flyoutLinks: articleFields.links,
      },
      ["id", "baseRevision", "requestId", "reason"],
    ),
    annotations: { ...publishNewsTool.annotations, destructiveHint: true },
  },
  {
    ...tool(
      "remove_menu_item",
      "Fjern et menypunkt fra toppmenyen (main), hamburgermenyen (flyout) eller begge (both). Bruk bare når brukeren ber om å fjerne menypunktet. Hent meny-ID, grunnrevisjon og eksakt lenkeadresse med get_menu. Treff med samme adresse fjernes i den valgte menyen. Andre punkter og selve siden beholdes. Gjenbruk requestId ved nytt forsøk.",
      {
        id: strings,
        baseRevision: number,
        requestId: strings,
        reason: strings,
        url: strings,
        menu: { enum: ["main", "flyout", "both"] },
      },
      ["id", "baseRevision", "requestId", "reason", "url", "menu"],
    ),
    annotations: { ...publishNewsTool.annotations, destructiveHint: true },
  },
];

const menuPath = "/hovedmeny";
async function menuTarget(site: Editor["site"]) {
  const [base, heads] = await Promise.all([getBaseContent(site), getHeads(site)]);
  const item = sectionContent(menuPath, base, heads);
  const id = item?.id ?? "redaksjon-hovedmeny";
  return { id, path: item?.path ?? menuPath, seed: base.find((i) => i.id === id) };
}

async function menuLists(
  site: Editor["site"],
  seed: ContentItem | undefined,
  history: Awaited<ReturnType<typeof getRevisions>>,
  revision: number,
) {
  const head = history.find((r) => r.number === revision);
  if (revision && !head) return fail(409, "Hent den gjeldende menyen før du publiserer.");
  const publicVersion = head ? head.publishedVersion : 0;
  const item = publicVersion === 0 ? seed : history.find((r) => r.number === publicVersion)?.item;
  const [menu] = item ? await hideRetiredMedia(site, [item]) : [];
  const { links, flyoutLinks } = menuFor(site, menu);
  const asLinks = (entries: string[][]) => entries.map(([url, label]) => ({ url, label }));
  return { links: asLinks(links), flyoutLinks: asLinks(flyoutLinks) };
}

async function publicationResult(site: Editor["site"], id: string, revision: number) {
  const published = (await getRevisions(site, id)).find((r) => r.number === revision);
  if (!published) return fail(503, "Kunne ikke bekrefte den publiserte revisjonen.");
  return {
    id,
    revision,
    state: published.stage,
    url: new URL(publicDestination(published.item.path), publicOrigin()).href,
  };
}

function publicationArgs(a: Record<string, unknown>) {
  const { requestId, reason } = a;
  if (!safeId(requestId) || typeof reason !== "string" || !reason.trim())
    return fail(422, "Oppgi forespørsels-ID og kommentar.");
  return { requestId, reason };
}

function revisionNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function newItemId(user: Editor, requestId: string) {
  return "ai-" +
    createHash("sha256")
      .update([user.id, user.client, user.site, requestId].join("|"))
      .digest("hex")
      .slice(0, 32);
}

function hasPendingChanges(head: Awaited<ReturnType<typeof getRevisions>>[number]) {
  return head.stage !== "published" &&
    !(head.stage === "discarded" && head.publishedVersion !== null);
}

async function call(
  user: Editor,
  name: string,
  a: Record<string, unknown>,
  url: URL,
) {
  const { readAnalytics, publishNews, editNews, publishPages, publishMenu, withdrawContent, ...actor } = user;
  const { site } = actor;
  if (name === "get_analytics") {
    if (!readAnalytics) return fail(403, "Tilkoblingen har ikke tilgang til besøksstatistikk.");
    if (typeof a !== "object" || Array.isArray(a) || Object.keys(a).some(key => key !== "period"))
      return fail(422, "Bare feltet «period» er tillatt for besøksstatistikk.");
    const selection = a.period ?? defaultAnalyticsPreset;
    const period = getAnalyticsPeriod(typeof selection === "string" ? selection : undefined);
    if (!period.selection)
      return fail(422, "Velg en gyldig periode eller dato til og med i dag.");
    await limit(site, "analytics:" + createHash("sha256").update(user.id).digest("hex"), 60, 10);
    const stats = await getSiteAnalytics(site, period);
    if (!stats) return fail(503, "Besøksstatistikk er ikke koblet til på dette nettstedet.");
    if (stats.visitors === undefined && stats.pageviews === undefined && !stats.pages &&
        stats.sermonPlays === undefined && !stats.dailyVisitors)
      return fail(503, "Besøksstatistikk er midlertidig utilgjengelig.");

    const date = (day: number) => new Date(day).toISOString().slice(0, 10);
    return {
      site,
      period: period.selection,
      timeZone: period.days === 1 ? "Europe/Oslo" : "UTC",
      from: date(period.days === 1 ? period.lastDay : period.start),
      through: date(period.lastDay),
      partial: period.partial,
      visitors: stats.visitors ?? null,
      pageviews: stats.pageviews ?? null,
      topPages: stats.pages ?? null,
      ...(site === "kirke" && { sermonPlays: stats.sermonPlays ?? null }),
      ...(period.days > 1 && {
        dailyVisitors: stats.dailyVisitors?.map(({ day, visitors }) => ({
          date: date(day), visitors: visitors ?? null,
        })) ?? null,
        previousVisitors: stats.previousVisitors ?? null,
        ...(site === "kirke" && { previousSermonPlays: stats.previousSermonPlays ?? null }),
      }),
    };
  }
  if (name === "check_format") {
    if (typeof a.body !== "string" || a.body.length > markdownBody.maxLength ||
      (a.pageLayout !== undefined && !pageLayouts.some(layout => layout === a.pageLayout)) ||
      (a.kind !== undefined && !["page", "post", "sermon"].includes(String(a.kind)))) {
      return fail(422, "Kontroller tekst, innholdstype og sideoppsett.");
    }
    const item: Pick<ContentItem, "site" | "kind" | "body" | "path" | "summary" | "title" | "pageLayout"> = {
      site, kind: a.kind === "post" || a.kind === "sermon" ? a.kind : "page",
      body: a.body, path: typeof a.path === "string" ? a.path : "",
      summary: typeof a.summary === "string" ? a.summary : "", title: typeof a.title === "string" ? a.title : "",
      pageLayout: pageLayouts.find(layout => layout === a.pageLayout),
    };
    return formatReport(item, usesSectionCards(item));
  }
  if (name === "search_content" || name === "get_content") {
    const headBefore = name === "get_content" && safeId(a.id) ?
      (await getRevisions(site, a.id))[0] : undefined;
    const items = (await getPublishedItems(site)).filter(
      (i) => (user.shareIds?.includes(i.id) && i.kind !== "event") ||
        (editNews && i.kind === "post") ||
        (publishPages && i.kind === "page" && !sectionPaths.has(canonicalPath(i.path))) ||
        (withdrawContent && assistantCanWithdraw(i)),
    );
    if (name === "search_content") {
      const q = String(a.query ?? "")
        .slice(0, 250)
        .toLowerCase();
      return items
        .filter((i) => (i.title + " " + i.summary + " " + i.path).toLowerCase().includes(q))
        .slice(0, 30)
        .map((i) => ({ id: i.id, title: i.title, path: i.path }));
    }
    const i = items.find((x) => x.id === a.id);
    if (!i) return fail(404, "Innholdet er ikke delt.");
    const head = (await getRevisions(site, i.id))[0];
    if (head?.number !== headBefore?.number || (head && hasPendingChanges(head)))
      return fail(
        409,
        "Det finnes en annen redaksjonell endring. Be redaktøren gjennomgå den først.",
      );
    return {
      item: i, baseRevision: head?.number ?? 0,
      ...(publishNews && i.kind === "post" && {
        newsEditor: { site, account: user.id, client: user.client, enabled: Boolean(editNews) },
      }),
    };
  }
  const requestId = a.requestId;
  if (name === "propose_change") {
    if (
      !safeId(requestId) ||
      typeof a.baseRevision !== "number" ||
      !a.item ||
      typeof a.item !== "object" ||
      Array.isArray(a.item) ||
      typeof a.reason !== "string" ||
      !a.reason.trim()
    )
      return fail(422, "Forslaget mangler gyldige felter.");
    const autogenerated = newItemId(user, requestId);
    const id = a.id ?? autogenerated;
    if (!safeId(id)) return fail(422, "Ugyldig ID.");
    if (id !== autogenerated && !user.shareIds?.includes(id))
      return fail(403, "Innholdet er ikke delt.");
    const head = (await getRevisions(site, id))[0];
    // Only the first proposal against the actual public revision is permitted.
    // A retry carries the original requestId and is checked by the store receipt.
    if (head && head.number === a.baseRevision && hasPendingChanges(head))
      return fail(409, "Forslaget krever redaksjonell behandling.");
    if (
      id !== autogenerated &&
      !head &&
      !(await getBaseContent(site)).some((i) => i.id === id)
    )
      return fail(404, "Kilden finnes ikke.");
    const revision = await changeContent(site, actor, {
      action: "save",
      id,
      expected: a.baseRevision,
      requestId,
      value: a.item,
      reason: a.reason,
    });
    return {
      id,
      revision,
      state: "review",
      preview: new URL(
        "/admin/forhandsvisning?id=" +
          encodeURIComponent(id) +
          "&v=" +
          revision,
        url,
      ).href,
    };
  }
  if (name === "publish_news") {
    if (!publishNews)
      return fail(403, "Tilkoblingen har ikke tilgang til direkte publisering.");
    const publication = publicationArgs(a);
    const { item, id, baseRevision } = a;
    const creating = id === undefined && baseRevision === undefined &&
      item && typeof item === "object" && !Array.isArray(item);
    const usingProposal = safeId(id) && typeof baseRevision === "number" &&
      Number.isSafeInteger(baseRevision) && baseRevision > 0 && item === undefined;
    if (!creating && !usingProposal)
      return fail(422, "Oppgi enten en nyhet eller ID og revisjonsnummer for eget forslag.");
    const publicationId = usingProposal ? id : newItemId(user, publication.requestId);
    const revision = await changeContent(site, { ...actor, publishNews }, {
      action: "publish",
      id: publicationId,
      expected: usingProposal ? baseRevision : 0,
      requestId: publication.requestId,
      value: creating ? { ...item, kind: "post" } : undefined,
      reason: publication.reason,
    });
    return publicationResult(site, publicationId, revision);
  }
  if (name === "update_news") {
    if (!editNews) return fail(403, "Tilkoblingen har ikke tilgang til å rette nyheter.");
    const { id, baseRevision, item } = a;
    if (!safeId(id) || !revisionNumber(baseRevision))
      return fail(422, "Oppgi nyhetens ID og grunnrevisjon.");
    const fields = item && typeof item === "object" && !Array.isArray(item) ?
      Object.entries(item) : [];
    if (!fields.length || fields.some(([key, value]) =>
      !Object.hasOwn(newsTextFields, key) || typeof value !== "string"))
      return fail(422, "Oppgi bare endret tittel, ingress eller brødtekst.");
    const revision = await changeContent(site, { ...actor, editNews }, {
      action: "publish",
      id,
      expected: baseRevision,
      value: Object.fromEntries(fields),
      ...publicationArgs(a),
    });
    return publicationResult(site, id, revision);
  }
  if (name === "publish_page") {
    if (!publishPages) return fail(403, "Tilkoblingen har ikke tilgang til å publisere sider.");
    const publication = publicationArgs(a);
    const { id, baseRevision, item } = a;
    const fields = item && typeof item === "object" && !Array.isArray(item) ?
      Object.entries(item) : undefined;
    if ((item !== undefined && !fields?.length) ||
        fields?.some(([key]) => !Object.hasOwn(pageFields, key)))
      return fail(422, "Oppgi feltene på siden som skal endres.");
    const value: Partial<ContentItem> | undefined =
      fields && { ...Object.fromEntries(fields), kind: "page" };
    const creating = id === undefined && baseRevision === undefined;
    if (!creating && (!safeId(id) || !revisionNumber(baseRevision)))
      return fail(422, "Oppgi ID og grunnrevisjon for en eksisterende side.");
    if (creating && !value)
      return fail(422, "Oppgi innholdet til den nye siden.");
    const publicationId = typeof id === "string" ? id : newItemId(user, publication.requestId);
    if (!creating && baseRevision === 0 &&
        !(await getBaseContent(site)).some((i) => i.id === publicationId && i.kind === "page"))
      return fail(404, "Siden finnes ikke i grunninnholdet.");
    const revision = await changeContent(site, { ...actor, publishPages }, {
      action: "publish",
      id: publicationId,
      expected: typeof baseRevision === "number" ? baseRevision : 0,
      value,
      ...publication,
    });
    return publicationResult(site, publicationId, revision);
  }
  if (name === "unpublish_content") {
    if (!withdrawContent) return fail(403, "Tilkoblingen har ikke tilgang til avpublisering.");
    const { id, baseRevision } = a;
    if (!safeId(id) || !revisionNumber(baseRevision))
      return fail(422, "Oppgi ID og grunnrevisjon for innholdet som skal avpubliseres.");
    const revision = await changeContent(site, { ...actor, withdrawContent }, {
      action: "withdraw",
      id,
      expected: baseRevision,
      ...publicationArgs(a),
    });
    return publicationResult(site, id, revision);
  }
  if (name === "get_menu" || name === "publish_menu" || name === "remove_menu_item") {
    if (!publishMenu) return fail(403, "Tilkoblingen har ikke tilgang til å endre menyen.");
    const { id, path, seed } = await menuTarget(site);
    if (name === "get_menu") {
      const history = await getRevisions(site, id);
      const head = history[0];
      const baseRevision = head?.number ?? 0;
      return {
        id,
        baseRevision,
        hasPendingChanges: head?.stage === "draft" || head?.stage === "review" || head?.stage === "scheduled",
        ...await menuLists(site, seed, history, baseRevision),
      };
    }
    const publication = publicationArgs(a);
    const { baseRevision } = a;
    if (a.id !== id || !revisionNumber(baseRevision))
      return fail(409, "Hent den gjeldende menyen før du publiserer.");
    let { links, flyoutLinks } = a;
    if (name === "remove_menu_item") {
      const { url, menu } = a;
      if (typeof url !== "string" || !url.trim() ||
          (menu !== "main" && menu !== "flyout" && menu !== "both"))
        return fail(422, "Oppgi lenkeadressen og hvilken meny menypunktet skal fjernes fra.");
      // Build the same update on retries, even after a newer menu revision exists.
      const history = await getRevisions(site, id);
      const before = await menuLists(site, seed, history, baseRevision);
      const keep = (link: { url: string }) => link.url !== url;
      const main = menu === "flyout" ? before.links : before.links.filter(keep);
      const flyout = menu === "main" ? before.flyoutLinks : before.flyoutLinks.filter(keep);
      if (main.length === before.links.length && flyout.length === before.flyoutLinks.length)
        return fail(404, "Menypunktet finnes ikke i den valgte menyen.");
      links = main;
      flyoutLinks = flyout;
    }
    if ((links === undefined && flyoutLinks === undefined) ||
        [links, flyoutLinks].some((list) => list !== undefined && !Array.isArray(list)))
      return fail(422, "Oppgi menypunktene i ønsket rekkefølge.");
    const revision = await changeContent(site, { ...actor, publishMenu }, {
      action: "publish",
      id,
      expected: baseRevision,
      value: {
        kind: "page",
        path,
        ...(baseRevision === 0 && !seed && { title: "Hovedmeny", body: "", summary: "" }),
        ...(Array.isArray(links) && { links, ...(!links.length && { hideMainMenu: true }) }),
        ...(Array.isArray(flyoutLinks) && { flyoutLinks }),
      },
      ...publication,
    });
    return publicationResult(site, id, revision);
  }
  if (name === "get_status") {
    if (!safeId(a.id) || !Number.isSafeInteger(a.revision))
      return fail(422, "Ugyldig ID eller revisjon.");
    const history = await getRevisions(site, a.id),
      own = history.find(
        (r) =>
          r.number === a.revision &&
          r.source === user.client &&
          r.actor === user.id,
      );
    if (!own) return fail(404, "Forslaget finnes ikke.");
    return {
      id: a.id,
      revision: own.number,
      latestRevision: history[0].number,
      latestState: history[0].stage,
      preview: new URL(
        "/admin/forhandsvisning?id=" +
          encodeURIComponent(a.id) +
          "&v=" +
          own.number,
        url,
      ).href,
    };
  }
  return fail(404, "Ukjent handling.");
}
export async function POST(req: Request) {
  let rpcId: unknown = null;
  try {
    const url = new URL(req.url),
      origin = req.headers.get("origin");
    if (origin && !sameOrigin(req)) return fail(403, "Ugyldig opprinnelse.");
    const user = await assistant(getSite(), req.headers.get("authorization"));
    const data = await readObject(req);
    rpcId = data.id;
    if (data.jsonrpc !== "2.0")
      return json(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32600, message: "JSON-RPC 2.0 kreves." },
        },
        400,
      );
    if (data.id === undefined && data.method === "notifications/initialized")
      return new Response(null, { status: 202 });
    let result: unknown;
    if (data.method === "initialize")
      result = {
        protocolVersion: ["2025-11-25", "2025-06-18", "2025-03-26"].includes(
          data.params?.protocolVersion,
        )
          ? data.params.protocolVersion
          : "2025-11-25",
        capabilities: { tools: {} },
        serverInfo: { name: "bykirken-redaksjon", version: "1.0.0" },
      };
    else if (data.method === "tools/list")
      result = { tools: [
        ...tools,
        ...(user.readAnalytics ? [analyticsTool] : []),
        ...(user.publishNews ? [publishNewsTool] : []),
        ...(user.editNews ? [updateNewsTool] : []),
        ...(user.publishPages ? [publishPageTool] : []),
        ...(user.publishMenu ? menuTools : []),
        ...(user.withdrawContent ? [unpublishTool] : []),
      ] };
    else if (data.method === "ping") result = {};
    else if (data.method === "tools/call") {
      try {
        const content = await call(
          user,
          data.params.name,
          data.params.arguments ?? {},
          url,
        );
        result = { content: [{ type: "text", text: JSON.stringify(content) }] };
      } catch (e) {
        if (!(e instanceof CmsError)) throw e;
        result = {
          isError: true,
          content: [{ type: "text", text: e.status + " " + e.message }],
        };
      }
    } else
      return json({
        jsonrpc: "2.0",
        id: rpcId,
        error: { code: -32601, message: "Ukjent metode." },
      });
    return json({ jsonrpc: "2.0", id: rpcId, result });
  } catch (e) {
    const response = errorResponse(e);
    const config = builtin() ?? oauthConfig();
    if (response.status === 401)
      response.headers.set(
        "WWW-Authenticate",
        config
          ? 'Bearer resource_metadata="' +
              new URL(
                "/.well-known/oauth-protected-resource/api/assistant",
                config.resource,
              ).href +
              '", scope="bk:propose"'
          : 'Bearer realm="Bykirken"',
      );
    return response;
  }
}
