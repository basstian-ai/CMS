import type { LocalRecords } from "./persistence";
import { CmsError } from "./model";
import type { Site } from "../types";

export function supabaseConfig() {
  const explicit = process.env.BK_DATABASE === "supabase";
  if (!explicit && process.env.VERCEL_ENV !== "production") return null;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const token = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!explicit && !url && !token) return null;
  if (!url?.startsWith("https://") || !token)
    throw new CmsError(503, "Supabase er ikke konfigurert.");
  return { url, token };
}

type Config = NonNullable<ReturnType<typeof supabaseConfig>>;

export function supabaseHeaders(apiKey: string, userToken?: string) {
  const headers = new Headers({ apikey: apiKey, "Content-Type": "application/json" });
  // Legacy API keys are JWTs. Modern API keys go only in the apikey header.
  const bearer = userToken ?? (apiKey.startsWith("sb_") ? undefined : apiKey);
  if (bearer) headers.set("Authorization", "Bearer " + bearer);
  return headers;
}

export async function supabaseRpc<T>(config: Config, name: string, body: object): Promise<T> {
  const response = await fetch(new URL("/rest/v1/rpc/" + name, config.url), {
    method: "POST",
    headers: supabaseHeaders(config.token),
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new CmsError(503, "Supabase kunne ikke fullføre handlingen.");
  return response.json();
}

export function supabaseScope(site: Site) {
  const environment = process.env.VERCEL_ENV ||
    (process.env.NODE_ENV === "production" ? "production" : "local");
  return environment + ":" + site;
}

function expiresAt(name: string, value: string) {
  if (name.startsWith("request:")) return new Date(Date.now() + 30 * 86400_000);
  if (/^(session|limit):/.test(name)) {
    const record = JSON.parse(value);
    return new Date(record.until ?? record.expires);
  }
  return null;
}

// Both storage engines use the same operation keys. Postgres commits the shared
// state transition only if no other writer has changed the snapshot.
export async function supabaseOp<T>(
  config: Config,
  site: Site,
  command: (string | number)[],
  mutate: boolean,
  apply: (records: LocalRecords) => T,
): Promise<T> {
  const scope = supabaseScope(site);
  const prefix = "bk:v1:" + scope + ":";
  const keys =
    command[0] === "EVAL" ? command.slice(3, 3 + Number(command[2])) : command.slice(1, 2);
  const names = keys.map((name) => {
    if (typeof name !== "string" || !name.startsWith(prefix))
      throw new Error("Ugyldig databasenøkkel");
    return name.slice(prefix.length);
  });
  const groups = command[0] === "EVAL" || command[0] === "HGETALL" ? names : [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const snapshot = await supabaseRpc<{ version: string; records: LocalRecords }>(
      config, "bk_cms_read", { p_scope: scope, p_names: names, p_groups: groups },
    );
    const records: LocalRecords = Object.assign(Object.create(null), snapshot.records);
    const result = apply(records);
    if (!mutate) return result;

    const updates = Object.fromEntries(Object.entries(records)
      .filter(([name, value]) => !Object.hasOwn(snapshot.records, name) || snapshot.records[name] !== value)
      .map(([name, value]) => [name, { value, expiresAt: expiresAt(name, value) }]));
    const removals = Object.keys(snapshot.records).filter((name) => !Object.hasOwn(records, name));
    if (!Object.keys(updates).length && !removals.length) return result;
    if (await supabaseRpc<boolean>(config, "bk_cms_write", {
      p_scope: scope,
      p_version: snapshot.version,
      p_updates: updates,
      p_removals: removals,
    })) return result;
  }
  throw new CmsError(503, "Lageret er opptatt. Prøv igjen.");
}
