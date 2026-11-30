import { getSite } from "./site";
export function redisConfig() {
  const prefix = "BK_" + getSite().toUpperCase() + "_UPSTASH_REDIS_REST_";
  const url =
    process.env[prefix + "URL"] ||
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL;
  const token =
    process.env[prefix + "TOKEN"] ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}
export async function redis<T>(...command: (string | number)[]): Promise<T> {
  const c = redisConfig();
  if (!c) throw new Error("Upstash er ikke konfigurert");
  const res = await fetch(c.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + c.token,
    },
    body: JSON.stringify(command),
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error("Databasen er utilgjengelig");
  const payload = await res.json();
  if (payload.error) throw new Error("Databaseoperasjonen mislyktes");
  return payload.result;
}
export function key(suffix: string) {
  return [
    "bk-site-v1",
    process.env.VERCEL_ENV || "local",
    getSite(),
    suffix,
  ].join(":");
}
