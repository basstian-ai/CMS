import { builtin } from "../../../lib/cms/oauth-local";
import { sameOrigin } from "../../../lib/origin";
import { createHash } from "node:crypto";
import { getSite, publicOrigin } from "../../../lib/site";
import { getBaseContent } from "../../../lib/base-content";
import { assistant, type Editor } from "../../../lib/cms/auth";
import {
  changeContent,
  getPublishedItems,
  getRevisions,
} from "../../../lib/cms/store";
import { CmsError, fail, safeId } from "../../../lib/cms/model";
import { json, readObject, errorResponse } from "../../../lib/cms/http";
import { oauthConfig } from "../../../lib/cms/oauth";
import { pageLayouts } from "../../../lib/types";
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
const articleFields = {
  title: strings,
  path: strings,
  summary: strings,
  body: strings,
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
const tools = [
  tool(
    "search_content",
    "Søk i publisert innhold som er frigitt til denne assistenten.",
    { query: strings },
  ),
  tool(
    "get_content",
    "Hent delt, publisert innhold og revisjon for et endringsforslag.",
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

const publishNewsTool = {
  ...tool(
    "publish_news",
    "Publiser en ny nyhet på bykirken.no med en gang. Bruk bare når brukeren uttrykkelig ber om å publisere. Oppgi enten item med stien /nyheter/<navn>, eller id og baseRevision for ditt eget uendrede forslag til en ny nyhet. Gjenbruk requestId ved nytt forsøk.",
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
  const site = user.site;
  if (name === "search_content" || name === "get_content") {
    const items = (await getPublishedItems(site)).filter(
      (i) => user.shareIds?.includes(i.id) && i.kind !== "event",
    );
    if (name === "search_content") {
      const q = String(a.query ?? "")
        .slice(0, 250)
        .toLowerCase();
      return items
        .filter((i) => (i.title + " " + i.summary).toLowerCase().includes(q))
        .slice(0, 30)
        .map((i) => ({ id: i.id, title: i.title, path: i.path }));
    }
    const i = items.find((x) => x.id === a.id);
    if (!i) return fail(404, "Innholdet er ikke delt.");
    const head = (await getRevisions(site, i.id))[0];
    if (head && hasPendingChanges(head))
      return fail(
        409,
        "Det finnes en annen redaksjonell endring. Be redaktøren gjennomgå den først.",
      );
    return { item: i, baseRevision: head?.number ?? 0 };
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
    const { publishNews: _publishNews, ...proposalActor } = user;
    const revision = await changeContent(site, proposalActor, {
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
    if (!user.publishNews)
      return fail(403, "Tilkoblingen har ikke tilgang til direkte publisering.");
    if (!safeId(requestId) || typeof a.reason !== "string" || !a.reason.trim())
      return fail(422, "Oppgi forespørsels-ID og kommentar.");
    const { item, id, baseRevision } = a;
    const creating = id === undefined && baseRevision === undefined &&
      item && typeof item === "object" && !Array.isArray(item);
    const usingProposal = safeId(id) && typeof baseRevision === "number" &&
      Number.isSafeInteger(baseRevision) && baseRevision > 0 && item === undefined;
    if (!creating && !usingProposal)
      return fail(422, "Oppgi enten en nyhet eller ID og revisjonsnummer for eget forslag.");
    const publicationId = usingProposal ? id : newItemId(user, requestId);
    const revision = await changeContent(site, user, {
      action: "publish",
      id: publicationId,
      expected: usingProposal ? baseRevision : 0,
      value: creating ? { ...item, kind: "post" } : undefined,
      requestId,
      reason: a.reason,
    });
    const published = (await getRevisions(site, publicationId)).find((r) => r.number === revision);
    if (!published) return fail(503, "Kunne ikke bekrefte den publiserte revisjonen.");
    return {
      id: publicationId,
      revision,
      state: "published",
      url: new URL(published.item.path, publicOrigin()).href,
    };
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
      result = { tools: user.publishNews ? [...tools, publishNewsTool] : tools };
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
