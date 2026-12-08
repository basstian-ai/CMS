import { markdownMedia, nodeText } from "./markdown";
import { getMap, getText, dbOp, key } from "./cms/persistence";
import { head, del, BlobNotFoundError } from "@vercel/blob";
import { fail } from "./cms/model";
import type { Editor } from "./cms/auth";
import type { ContentItem, Site } from "./types";
export function privateBlobToken() {
  return process.env.BK_PRIVATE_BLOB_TOKEN || process.env.BK_PRIVATE_BLOB_READ_WRITE_TOKEN;
}
export type MediaRecord = {
  path: string;
  author: string;
  label: string;
  type: string;
  size: number;
  url?: string;
  approvedBy?: string;
  sha256?: string;
  approvedAt?: string;
  expectedSize?: number;
  confirmedAt?: string;
  phase?:
    "reserved" | "private" | "approving" | "approved" | "retiring" | "retired";
  operation?: string;
  leaseUntil?: number;
  retiredBy?: string;
  retiredAt?: string;
  retiredReason?: string;
  retiredUrl?: string;
};
export function canApproveMedia(
  editor: Pick<Editor, "id" | "role" | "site">,
  file: Pick<MediaRecord, "author" | "type">,
) {
  if (editor.role === "sermon-publisher")
    return editor.site === "kirke" && file.type === "audio/mpeg" && file.author === editor.id;
  return editor.role === "publisher" &&
    (file.type === "audio/mpeg" || file.type.startsWith("image/"));
}

export async function getMedia(site: Site, path: string) {
  const record = await getText(site, "file:" + path);
  return record ? (JSON.parse(record) as MediaRecord) : null;
}
export async function reserveMedia(site: Site, record: MediaRecord) {
  const k = "file:" + record.path,
    v = JSON.stringify(record);
  return dbOp(site, ["SET", key(site, k), v, "NX"], true, (db) => {
    if (db[k]) return null;
    db[k] = v;
    return "OK";
  });
}
export function validMediaPath(site: Site, path: string) {
  return new RegExp(
    "^" +
      site +
      "/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\\.(?:mp3|png|jpe?g|webp)$",
  ).test(path);
}
export async function advanceMedia(
  site: Site,
  old: MediaRecord,
  next: MediaRecord,
) {
  if (!validMediaPath(site, old.path) || old.path !== next.path)
    return fail(422, "Ugyldig mediereferanse.");
  const field = "file:" + old.path,
    previous = JSON.stringify(old),
    after = JSON.stringify(next);
  const lua =
    "if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); redis.call('HSET',KEYS[2],ARGV[3],ARGV[2]); return 1";
  const ok = await dbOp(
    site,
    [
      "EVAL",
      lua,
      2,
      key(site, field),
      key(site, "files"),
      previous,
      after,
      old.path,
    ],
    true,
    (db) => {
      if (db[field] !== previous) return 0;
      db[field] = after;
      db["files/" + old.path] = after;
      return 1;
    },
  );
  return Boolean(ok);
}
export async function confirmUpload(site: Site, path: string, actor?: string) {
  if (!validMediaPath(site, path)) return fail(422, "Ugyldig filreferanse.");
  const token = privateBlobToken();
  if (!token) return fail(503, "Privat lager er ikke tilkoblet.");
  for (let i = 0; i < 3; i++) {
    const f = await getMedia(site, path);
    if (!f || (actor && f.author !== actor))
      return fail(403, "Denne opplastingen tilhører en annen bruker.");
    if (f.retiredBy) return fail(410, "Filen er trukket tilbake.");
    if (f.confirmedAt || f.approvedBy) return;
    const object = await head(path, { token });
    if (
      object.pathname !== path ||
      object.contentType !== f.type ||
      object.size <= 0 ||
      (f.expectedSize !== undefined && object.size !== f.expectedSize) ||
      object.size > (f.type === "audio/mpeg" ? 300_000_000 : 12_000_000)
    )
      return fail(
        422,
        "Objektets størrelse eller filtype stemmer ikke med opplastingen.",
      );
    if (
      await advanceMedia(site, f, {
        ...f,
        expectedSize: object.size,
        size: object.size,
        confirmedAt: new Date().toISOString(),
        phase: "private",
      })
    )
      return;
  }
  return fail(409, "Filen ble endret. Prøv igjen.");
}
function expectedPublicPath(site: Site, f: MediaRecord) {
  if (!validMediaPath(site, f.path))
    return fail(422, "Ugyldig mediereferanse.");
  const path = "approved/" + f.path;
  const address = f.retiredUrl ?? f.url;
  if (address) {
    const url = new URL(address);
    if (
      url.protocol !== "https:" ||
      !url.hostname.endsWith(".public.blob.vercel-storage.com") ||
      url.pathname !== "/" + path ||
      url.username ||
      url.password ||
      url.port
    )
      return fail(
        422,
        "Offentlig referanse stemmer ikke med den registrerte filen.",
      );
  }
  return path;
}
async function removeOwned(path: string, token: string | undefined) {
  if (!token) return fail(503, "Medielageret er ikke tilkoblet.");
  try {
    await del(path, { token });
  } catch (error) {
    if (!(error instanceof BlobNotFoundError)) throw error;
  }
}
export async function finishRetirement(
  site: Site,
  f: MediaRecord,
  remove = removeOwned,
) {
  if (f.phase === "retired") return true;
  if (f.phase !== "retiring" || !f.retiredBy)
    return fail(409, "Ingen tilbaketrekking pågår.");
  const output = expectedPublicPath(site, f);
  // The paths are reconstructed from the reserved site + UUID. Each token is scoped to its own store.
  if (f.url || f.retiredUrl || f.operation)
    await remove(output, process.env.BLOB_READ_WRITE_TOKEN);
  await remove(f.path, privateBlobToken());
  if ((f.leaseUntil ?? 0) > Date.now()) return false;
  return advanceMedia(site, f, {
    ...f,
    phase: "retired",
    operation: undefined,
    leaseUntil: undefined,
  });
}
export async function retireMedia(
  site: Site,
  path: string,
  actor: string,
  reason: string,
) {
  if (!validMediaPath(site, path)) return fail(422, "Ugyldig filreferanse.");
  for (let i = 0; i < 3; i++) {
    const f = await getMedia(site, path);
    if (!f) return fail(404, "Filen finnes ikke.");
    expectedPublicPath(site, f);
    if (f.phase === "retired") return true;
    if (f.phase === "retiring") return finishRetirement(site, f);
    const retired: MediaRecord = {
      ...f,
      phase: "retiring",
      retiredAt: new Date().toISOString(),
      retiredBy: actor,
      retiredReason: reason,
      retiredUrl: f.url,
      url: undefined,
    };
    if (await advanceMedia(site, f, retired))
      return finishRetirement(site, retired);
  }
  return fail(409, "Mediefilen ble endret. Prøv igjen.");
}
function blobAddress(value: string | undefined) {
  if (!value || !/^https?:\/\//i.test(value)) return undefined;
  try {
    const url = new URL(value);
    return url.hostname.endsWith(".blob.vercel-storage.com") ? url : undefined;
  } catch {
    return undefined;
  }
}
export function managedMediaReferences(site: Site, item: ContentItem) {
  const refs: { path: string; url: string }[] = [];
  for (const value of [
    item.audio,
    item.image,
    ...markdownMedia(item.body).map(node => node.url),
    ...(item.people ?? []).map(p => p.photo),
    ...(item.links ?? []).map((l) => l.url),
    ...(item.flyoutLinks ?? []).map((l) => l.url),
  ]) {
    const u = blobAddress(value);
    if (!u) continue;
    const path = u.pathname.slice("/approved/".length);
    if (
      u.protocol !== "https:" || !u.hostname.endsWith(".public.blob.vercel-storage.com") ||
      !u.pathname.startsWith("/approved/") ||
      !validMediaPath(site, path)
    )
      fail(422, "Velg en godkjent fil fra dette nettstedets mediebibliotek.");
    refs.push({ path, url: u.origin + u.pathname });
  }
  return refs;
}
export async function mediaList(site: Site) {
  return Object.values(await getMap(site, "files")).map(
    (v) => JSON.parse(v) as MediaRecord,
  );
}
export const mediaTypes: Record<string, string> = {
  mp3: "audio/mpeg",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
export function checkSignature(type: string, b: Buffer) {
  if (type === "audio/mpeg")
    return (
      b.toString("ascii", 0, 3) === "ID3" ||
      (b[0] === 255 && (b[1] & 0xe0) === 0xe0)
    );
  if (type === "image/jpeg")
    return b[0] === 255 && b[1] === 216 && b[2] === 255;
  if (type === "image/png")
    return b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  return (
    type === "image/webp" &&
    b.toString("ascii", 0, 4) === "RIFF" &&
    b.toString("ascii", 8, 12) === "WEBP"
  );
}

// Keep immutable editorial history intact while withdrawing live links immediately.
export async function hideRetiredMedia(site: Site, items: ContentItem[]) {
  const isBlob = (value: string | undefined) => Boolean(blobAddress(value));
  if (
    !items.some(
      (i) =>
        isBlob(i.image) ||
        isBlob(i.audio) ||
        i.people?.some(p => isBlob(p.photo)) || markdownMedia(i.body).some(node => isBlob(node.url)) ||
        i.links?.some((l) => isBlob(l.url)) ||
        i.flyoutLinks?.some((l) => isBlob(l.url)),
    )
  )
    return items;
  const allowed = new Set(
    (await mediaList(site))
      .filter((f) => f.approvedBy && !f.retiredBy && f.url)
      .map((f) => f.url),
  );
  function visible(s: string | undefined) {
    const url = blobAddress(s);
    return !url || allowed.has(url.origin + url.pathname);
  }
  function filterBody(body: string) {
    let end = 0;
    const parts: string[] = [];
    for (const node of markdownMedia(body)) {
      if (visible(node.url)) continue;
      const start = node.position!.start.offset!;
      if (start < end) continue; // An enclosing link was already removed.
      parts.push(body.slice(end, start));
      if (node.type === "link") {
        parts.push(nodeText(node).replace(/[^\p{L}\p{N}\s]/gu, char => "&#" + char.codePointAt(0) + ";"));
      }
      end = node.position!.end.offset!;
    }
    return parts.join("") + body.slice(end);
  }
  return items.map((i) => ({
    ...i,
    body: filterBody(i.body),
    people: i.people?.map(p => visible(p.photo) ? p : { ...p, photo: undefined }),
    image: visible(i.image) ? i.image : undefined,
    audio: visible(i.audio) ? i.audio : undefined,
    links: i.links?.filter((l) => visible(l.url)),
    flyoutLinks: i.flyoutLinks?.filter((l) => visible(l.url)),
  }));
}
export async function retryRetirements(site: Site) {
  const files = await mediaList(site);
  const pending = files
    .filter((f) => f.phase === "retiring" && (f.leaseUntil ?? 0) <= Date.now())
    .slice(0, 20);
  for (const file of pending) await finishRetirement(site, file);
  return pending.length;
}
