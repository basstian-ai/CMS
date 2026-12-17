import {
  isSectionPage,
  publishedAddressLocked,
  unavailableAddress,
} from "./addresses";
import { createHash } from "node:crypto";
import type { ContentItem, Site } from "../types";
import { mediaList, managedMediaReferences, hideRetiredMedia } from "../media";
import { getBaseContent, oldChurchContactId } from "../base-content";
import {
  canonicalPath,
  fail,
  nextRevision,
  safeId,
  validateItem,
  type Actor,
  type Audit,
  type Change,
  type Revision,
} from "./model";
import { dbOp, getMap, getText, key, readonlyPreview } from "./persistence";

export async function getPublishedItems(site: Site): Promise<ContentItem[]> {
  const base = new Map(
    (await getBaseContent(site)).map((item) => [item.id, item]),
  );
  if (readonlyPreview()) return Array.from(base.values());
  for (const [id, value] of Object.entries(await getMap(site, "published"))) {
    if (site === "kirke" && id === oldChurchContactId) continue;
    if (value === "null") base.delete(id);
    else base.set(id, JSON.parse(value));
  }
  const items = Array.from(base.values());
  // Earlier CMS releases allowed a post to go live with an empty date.
  await Promise.all(
    items
      .filter((item) => item.kind === "post" && !item.date)
      .map(async (item) => {
        const first = (await getRevisions(site, item.id))
          .reverse()
          .find((r) => r.stage === "published");
        if (first) item.date = first.date;
      }),
  );
  return hideRetiredMedia(site, items);
}
export async function getRevisions(
  site: Site,
  id: string,
): Promise<Revision[]> {
  const records = await getMap(site, "history:" + id);
  return Object.values(records)
    .map((record) => JSON.parse(record) as Revision)
    .sort((a, b) => b.number - a.number);
}
export async function getHeads(site: Site) {
  return Object.values(await getMap(site, "heads")).map(
    (r) => JSON.parse(r) as Revision,
  );
}
export async function auditTrail(site: Site) {
  const rows = await dbOp<string[]>(
    site,
    ["LRANGE", key(site, "audit"), 0, 99],
    false,
    (db) => JSON.parse(db.audit ?? "[]").slice(0, 100),
  );
  return rows.map((row) => JSON.parse(row) as Audit);
}
const commit = `
local receipt=redis.call('GET',KEYS[6]); if receipt then return receipt end
local current=redis.call('HGET',KEYS[1],ARGV[1])
if (current and cjson.decode(current).number or 0)~=tonumber(ARGV[2]) then return 'conflict' end
local media=cjson.decode(ARGV[10])
for _,ref in ipairs(media) do
 local raw=redis.call('HGET',KEYS[8],ref.path)
 if not raw then return 'retired' end
 local f=cjson.decode(raw)
 if f.retiredBy or f.url~=ref.url or not f.approvedBy then return 'retired' end
end
if ARGV[6]~='' then
 local owner=redis.call('HGET',KEYS[5],ARGV[6])
 if owner and owner~=ARGV[1] then return 'occupied' end
end
for _,path in ipairs(cjson.decode(ARGV[11])) do
 if redis.call('HGET',KEYS[5],path)==ARGV[1] then redis.call('HDEL',KEYS[5],path) end
end
redis.call('HSET',KEYS[2],ARGV[3],ARGV[4])
redis.call('HSET',KEYS[1],ARGV[1],ARGV[4])
if ARGV[6]~='' then redis.call('HSET',KEYS[5],ARGV[6],ARGV[1]) end
if ARGV[7]~='' then redis.call('HSET',KEYS[3],ARGV[1],ARGV[7]) end
redis.call('LPUSH',KEYS[4],ARGV[5])
if ARGV[9]~='' then redis.call('HSET',KEYS[7],ARGV[1],ARGV[9]) else redis.call('HDEL',KEYS[7],ARGV[1]) end
redis.call('SET',KEYS[6],ARGV[8],'EX',2592000)
return ARGV[8]`;
export async function changeContent(
  site: Site,
  actor: Actor,
  input: {
    action: Change;
    id: string;
    expected: number;
    requestId: string;
    value?: Partial<ContentItem>;
    target?: number;
    reason?: string;
    scheduledAt?: string;
  },
) {
  const { action, id, expected, requestId } = input;
  if (
    !safeId(id) ||
    !safeId(requestId) ||
    !Number.isSafeInteger(expected) ||
    expected < 0
  )
    fail(422, "Ugyldig ID eller versjon.");
  if (
    ![
      "save",
      "discard",
      "submit",
      "return",
      "publish",
      "restore",
      "withdraw",
      "schedule",
    ].includes(action)
  )
    fail(422, "Ukjent handling.");
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ site, actor, ...input }))
    .digest("hex");
  const rkey =
    "request:" +
    createHash("sha256")
      .update(actor.id + ":" + (actor.client ?? "") + ":" + requestId)
      .digest("hex");
  function result(encoded: string): number {
    if (encoded === "conflict")
      return fail(409, "En nyere revisjon finnes. Åpne innholdet på nytt.");
    if (encoded === "retired")
      return fail(
        422,
        "En fil har mistet publiseringsretten. Velg en godkjent fil i mediebiblioteket.",
      );
    if (encoded === "occupied")
      return fail(409, "Nettadressen er allerede i bruk.");
    const receipt = JSON.parse(encoded);
    if (receipt.hash !== fingerprint)
      fail(409, "Forespørsels-ID er allerede brukt med andre data.");
    return receipt.number;
  }
  const replay = await getText(site, rkey);
  if (replay) return result(replay);
  const seedItems = await getBaseContent(site),
    seed = seedItems.find((i) => i.id === id);
  const entries = await getRevisions(site, id),
    current = entries[0] ?? null;
  const patchContent = actor.client && action === "publish" &&
    (actor.publishPages || actor.publishMenu || actor.editNews);
  const patchBase = actor.publishMenu && current?.publishedVersion === null ?
    { title: "Hovedmeny", summary: "", body: "" } : current?.item ?? seed;
  const value = input.value && validateItem(
    site, id, patchContent ? { ...patchBase, ...input.value } : input.value, seed,
  );
  const historical =
    input.target === 0
      ? seed
      : entries.find((r) => r.number === input.target)?.item;
  const publishedItem =
    action === "discard"
      ? current?.publishedVersion === 0
        ? seed
        : entries.find((r) => r.number === current?.publishedVersion)?.item
      : undefined;
  const publications = entries.filter((r) => r.stage === "published");
  if (actor.role === "sermon-publisher" && publications.length)
    fail(403, "Publiserte taler redigeres av en publiseringsansvarlig.");
  const latestPublished = publications[0];
  const firstPublished = publications.at(-1);
  const next = nextRevision({
    history: entries,
    seed,
    actor,
    action,
    expected,
    value,
    historical,
    publishedItem,
    reason: input.reason,
    scheduledAt: input.scheduledAt,
  });
  // Retain the first publication date when updating an older, undated post.
  if (
    action === "publish" &&
    next.item.kind === "post" &&
    !(value ?? current?.item)?.date &&
    latestPublished
  ) {
    next.item.date = latestPublished.item.date ?? firstPublished!.date;
  }
  const originalPath = seed?.path ?? latestPublished?.item.path;
  const locked = publishedAddressLocked(site, seed, entries);
  if (
    locked &&
    originalPath &&
    action === "restore" &&
    historical &&
    unavailableAddress(site, historical.path)
  )
    next.item = { ...next.item, path: originalPath };
  if (locked && next.item.path !== originalPath)
    fail(422, "Behold publisert nettadresse slik at gamle lenker virker.");
  if (
    (current && next.item.kind !== current.item.kind) ||
    (seed && next.item.kind !== seed.kind)
  )
    fail(422, "Innholdstypen kan ikke endres.");
  if (
    seed?.kind === "sermon" &&
    (next.item.audio !== seed.audio || next.item.date !== seed.date)
  )
    fail(
      422,
      "Behold lydadresse og dato for importerte episoder slik at abonnementene fortsetter å virke.",
    );
  if (
    (action === "publish" || action === "schedule") &&
    next.item.kind === "sermon" &&
    !seed
  ) {
    if (!next.item.date) fail(422, "Velg en publiseringsdato for RSS-feeden.");
    const files = await mediaList(site);
    if (
      !files.some(
        (f) =>
          f.url === next.item.audio &&
          f.type === "audio/mpeg" &&
          f.size > 0 &&
          f.approvedBy &&
          !f.retiredBy &&
          (actor.role !== "sermon-publisher" || f.author === actor.id),
      )
    )
      fail(422, "Velg en godkjent MP3 fra mediebiblioteket før publisering.");
  }
  const normalized = canonicalPath(next.item.path);
  const releaseOnly =
    action === "withdraw" || action === "discard" || action === "return";
  if (!releaseOnly) {
    const special =
      isSectionPage(next.item) &&
      (id === "redaksjon-" + normalized.slice(1) ||
        (current &&
          isSectionPage(current.item) &&
          canonicalPath(current.item.path) === normalized));
    if (!seed && !special && unavailableAddress(site, next.item.path))
      fail(
        422,
        "Adressen brukes av nettstedet eller en videresending. Velg en annen nettadresse.",
      );
    if (
      seedItems.some((i) => i.id !== id && canonicalPath(i.path) === normalized)
    )
      fail(409, "Nettadressen er opptatt.");
  }
  const route = releaseOnly ? "" : normalized;
  const previousRoute = current ? canonicalPath(current.item.path) : "";
  const reservedPublication = originalPath ? canonicalPath(originalPath) : "";
  const releaseRoutes: string[] = [];
  if (
    previousRoute &&
    previousRoute !== reservedPublication &&
    (action === "discard" || (route && previousRoute !== route))
  )
    releaseRoutes.push(previousRoute);
  if (
    action === "publish" &&
    originalPath &&
    !locked &&
    reservedPublication !== route
  ) {
    releaseRoutes.push(
      reservedPublication,
      originalPath.replace(/\/+$/, "").toLowerCase().normalize("NFC"),
    );
  }

  if (route && !seed) {
    const routes = await getMap(site, "routes");
    // Former index keys could still contain percent-encoded characters.
    if (
      Object.entries(routes).some(
        ([path, owner]) => owner !== id && canonicalPath(path) === route,
      )
    )
      fail(409, "Nettadressen er allerede i bruk. Velg en annen nettadresse.");
    if (routes[route] !== id) {
      // Before drafts reserved addresses, two drafts could share one address.
      // Either existing draft may claim it. A new draft must choose another.
      const continuing =
        current && previousRoute === route && current.stage !== "discarded";
      const occupied = (await getHeads(site)).some(
        (h) =>
          h.item.id !== id &&
          canonicalPath(h.item.path) === route &&
          (h.publishedVersion !== null ||
            (!continuing && h.stage !== "discarded")),
      );
      if (occupied)
        fail(
          409,
          "Nettadressen er allerede i bruk. Velg en annen nettadresse.",
        );
    }
  }
  const published =
    action === "publish"
      ? JSON.stringify(next.item)
      : action === "withdraw"
        ? "null"
        : "";
  const entry: Audit = {
    id,
    version: next.number,
    actor: actor.id,
    source: next.source,
    action,
    date: next.date,
  };
  const audit = JSON.stringify(entry),
    revision = JSON.stringify(next),
    receipt = JSON.stringify({ hash: fingerprint, number: next.number });
  const plan = next.scheduledAt
    ? JSON.stringify({
        id,
        expected: next.number,
        actor: actor.id,
        date: next.scheduledAt,
      })
    : "";
  const mediaRefs =
    action === "publish" || action === "schedule"
      ? managedMediaReferences(site, next.item)
      : [];
  const keys = [
    "heads",
    "history:" + id,
    "published",
    "audit",
    "routes",
    rkey,
    "scheduled",
    "files",
  ].map((k) => key(site, k));
  const outcome = await dbOp<string>(
    site,
    [
      "EVAL",
      commit,
      keys.length,
      ...keys,
      id,
      expected,
      next.number,
      revision,
      audit,
      route,
      published,
      receipt,
      plan,
      JSON.stringify(mediaRefs),
      JSON.stringify(releaseRoutes),
    ],
    true,
    (db) => {
      if (db[rkey]) return db[rkey];
      if ((JSON.parse(db["heads/" + id] ?? "null")?.number ?? 0) !== expected)
        return "conflict";
      for (const ref of mediaRefs) {
        const f = JSON.parse(db["files/" + ref.path] ?? "null");
        if (!f?.approvedBy || f.retiredBy || f.url !== ref.url)
          return "retired";
      }
      if (route && db["routes/" + route] && db["routes/" + route] !== id)
        return "occupied";
      for (const path of releaseRoutes) {
        if (db["routes/" + path] === id) delete db["routes/" + path];
      }
      db["heads/" + id] = revision;
      db["history:" + id + "/" + next.number] = revision;
      if (route) db["routes/" + route] = id;
      if (published) db["published/" + id] = published;
      if (plan) db["scheduled/" + id] = plan;
      else delete db["scheduled/" + id];
      db.audit = JSON.stringify([audit, ...JSON.parse(db.audit ?? "[]")]);
      db[rkey] = receipt;
      return receipt;
    },
  );
  return result(outcome);
}
