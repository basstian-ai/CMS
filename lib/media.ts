import { getMap, getText, dbOp, key } from "./cms/persistence";
import type { Site } from "./types";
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
  retiredBy?: string;
};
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
// Blob callbacks may arrive more than once, including after a manual approval.
export function indexMedia(site: Site, path: string, record?: MediaRecord) {
  const k = "file:" + path;
  const script =
    "if ARGV[2]~='' then redis.call('SET',KEYS[1],ARGV[2]) end; local v=redis.call('GET',KEYS[1]);if v then redis.call('HSET',KEYS[2],ARGV[1],v) end;return 1";
  return dbOp(
    site,
    [
      "EVAL",
      script,
      2,
      key(site, k),
      key(site, "files"),
      path,
      record ? JSON.stringify(record) : "",
    ],
    true,
    (db) => {
      if (record) db[k] = JSON.stringify(record);
      if (db[k]) db["files/" + path] = db[k];
      return 1;
    },
  );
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
