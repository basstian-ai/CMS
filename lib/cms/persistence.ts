import { mkdir, readFile, rename, rmdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Site } from "../types";
import { CmsError } from "./model";
import { supabaseConfig, supabaseOp } from "./supabase";

export type LocalRecords = Record<string, string>;
export function readonlyPreview() {
  const prefix = process.env.BK_SITE === "skole" ? "BK_SKOLE_" : "BK_KIRKE_";
  if (
    process.env.VERCEL_ENV === "preview" &&
    process.env.BK_DATABASE !== "supabase" &&
    ![
      prefix + "UPSTASH_REDIS_REST_URL",
      prefix + "UPSTASH_REDIS_REST_TOKEN",
      "UPSTASH_REDIS_REST_URL",
      "UPSTASH_REDIS_REST_TOKEN",
      "KV_REST_API_URL",
      "KV_REST_API_TOKEN",
    ].some((k) => Boolean(process.env[k]))
  )
    return true;
  return (
    process.env.BK_READONLY_PREVIEW === "1" &&
    (process.env.VERCEL_ENV === "preview" ||
      (!process.env.VERCEL_ENV && process.env.NODE_ENV !== "production"))
  );
}
function redisConfig(site: Site) {
  const prefix = site === "kirke" ? "BK_KIRKE_" : "BK_SKOLE_";
  const url =
    process.env[prefix + "UPSTASH_REDIS_REST_URL"] ??
    process.env.UPSTASH_REDIS_REST_URL ??
    process.env.KV_REST_API_URL;
  const token =
    process.env[prefix + "UPSTASH_REDIS_REST_TOKEN"] ??
    process.env.UPSTASH_REDIS_REST_TOKEN ??
    process.env.KV_REST_API_TOKEN;
  if (Boolean(url) !== Boolean(token))
    throw new CmsError(503, "Databasen er ufullstendig konfigurert.");
  if (url && token) {
    if (!url.startsWith("https://"))
      throw new CmsError(503, "Databasen krever HTTPS.");
    return { url, token };
  }
  if (process.env.NODE_ENV === "production" || process.env.VERCEL)
    throw new CmsError(503, "Databasen er ikke konfigurert.");
  return null;
}
export function persistentDatabaseConfigured(site: Site) {
  if (readonlyPreview()) return false;
  return Boolean(supabaseConfig() ?? redisConfig(site));
}
async function local<T>(
  site: Site,
  mutate: boolean,
  op: (db: LocalRecords) => T,
): Promise<T> {
  const dir = path.resolve(process.env.BK_CMS_LOCAL_DIR ?? ".bk-local");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, site + ".json"),
    lock = file + ".lock";
  if (mutate) {
    let acquired = false;
    for (let n = 0; n < 60 && !acquired; n++) {
      try {
        await mkdir(lock);
        acquired = true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        await new Promise((r) => setTimeout(r, 25));
      }
    }
    if (!acquired) throw new CmsError(503, "Lageret er opptatt. Prøv igjen.");
  }
  try {
    let db: LocalRecords = Object.create(null);
    try {
      db = Object.assign(
        Object.create(null),
        JSON.parse(await readFile(file, "utf8")),
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const result = op(db);
    if (mutate) {
      const tmp = file + "." + randomUUID() + ".tmp";
      await writeFile(tmp, JSON.stringify(db), { mode: 0o600 });
      await rename(tmp, file);
    }
    return result;
  } finally {
    if (mutate) await rmdir(lock);
  }
}
export async function dbOp<T>(
  site: Site,
  command: (string | number)[],
  mutate: boolean,
  localOp: (db: LocalRecords) => T,
): Promise<T> {
  if (readonlyPreview())
    throw new CmsError(503, "Denne forhåndsvisningen er skrivebeskyttet.");
  const supabase = supabaseConfig();
  if (supabase) return supabaseOp(supabase, site, command, mutate, localOp);
  const options = redisConfig(site);
  if (!options) return local(site, mutate, localOp);
  const response = await fetch(options.url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + options.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok)
    throw new CmsError(
      503,
      "Databasen svarte ikke. Kontroller status før nytt forsøk.",
    );
  const result = await response.json();
  if (result.error)
    throw new CmsError(503, "Databasen kunne ikke fullføre handlingen.");
  return result.result as T;
}
export const key = (site: Site, suffix: string) =>
  "bk:v1:" +
  (process.env.VERCEL_ENV ||
    (process.env.NODE_ENV === "production" ? "production" : "local")) +
  ":" +
  site +
  ":" +
  suffix;
export async function getText(site: Site, k: string): Promise<string | null> {
  return dbOp(site, ["GET", key(site, k)], false, (db) => db[k] ?? null);
}
export async function getMap(
  site: Site,
  k: string,
): Promise<Record<string, string>> {
  const pairs = await dbOp<string[]>(
    site,
    ["HGETALL", key(site, k)],
    false,
    (db) =>
      Object.entries(db)
        .filter(([field]) => field.startsWith(k + "/"))
        .flatMap(([field, value]) => [field.slice(k.length + 1), value]),
  );
  return Object.fromEntries(
    Array.from({ length: pairs.length / 2 }, (_, i) => [
      pairs[i * 2],
      pairs[i * 2 + 1],
    ]),
  );
}
export async function limit(
  site: Site,
  bucket: string,
  seconds: number,
  maximum: number,
) {
  const k = "limit:" + bucket;
  const n = await dbOp<number>(
    site,
    [
      "EVAL",
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",
      1,
      key(site, k),
      seconds,
    ],
    true,
    (db) => {
      const now = Date.now();
      for (const [field, encoded] of Object.entries(db)) {
        if (field.startsWith("limit:") && JSON.parse(encoded).until <= now)
          delete db[field];
      }
      const item = JSON.parse(db[k] ?? "null") ?? {
        n: 0,
        until: now + seconds * 1000,
      };
      item.n++;
      db[k] = JSON.stringify(item);
      return item.n;
    },
  );
  if (n > maximum)
    throw new CmsError(429, "For mange forsøk. Prøv igjen senere.");
}
