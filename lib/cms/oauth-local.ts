import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Site } from "../types";
import { fail } from "./model";
import { dbOp, getText, key } from "./persistence";
export const SCOPE = "bk:propose";
type Client = {
  id: string;
  name: string;
  secretHash: string;
  redirects: string[];
};
const digest = (v: string) => createHash("sha256").update(v).digest("hex");
export function builtin() {
  const resource = process.env.BK_ASSISTANT_RESOURCE;
  if (
    !resource ||
    !process.env.BK_ASSISTANT_CLIENTS ||
    process.env.BK_ASSISTANT_ISSUER
  )
    return null;
  const target = new URL(resource);
  if (
    target.pathname !== "/api/assistant" ||
    target.search ||
    target.hash ||
    target.username ||
    target.password
  )
    return null;
  if (
    target.protocol !== "https:" &&
    !(
      process.env.NODE_ENV !== "production" &&
      target.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(target.hostname)
    )
  )
    return null;
  return { issuer: target.origin, resource: target.href };
}
function client(id: string) {
  if (!builtin()) return fail(404, "Lokal OAuth er ikke konfigurert.");
  const list: Client[] = JSON.parse(process.env.BK_ASSISTANT_CLIENTS!);
  const c = list.find((c) => c.id === id);
  if (!c) return fail(400, "Ukjent klient.");
  return c;
}
export function authorization(params: URLSearchParams) {
  const config = builtin();
  if (!config) return fail(404, "Lokal OAuth er ikke konfigurert.");
  if (params.toString().length > 6000)
    return fail(400, "Forespørselen er for stor.");
  const id = params.get("client_id") ?? "",
    c = client(id),
    redirect = params.get("redirect_uri") ?? "",
    state = params.get("state") ?? "",
    challenge = params.get("code_challenge") ?? "";
  const resource = params.get("resource") ?? config.resource;
  if (
    params.get("response_type") !== "code" ||
    !c.redirects.includes(redirect) ||
    new URL(redirect).protocol !== "https:" ||
    state.length > 2048 ||
    !/^[\w-]{43}$/.test(challenge) ||
    params.get("code_challenge_method") !== "S256" ||
    (params.get("scope") ?? SCOPE).trim() !== SCOPE ||
    params.getAll("resource").length > 1 ||
    resource !== config.resource
  )
    return fail(400, "Ugyldig klient, returadresse, PKCE eller tilgang.");
  return { id, name: c.name, redirect, state, challenge, resource };
}
export function unpack(request: string) {
  if (!/^[\w-]{1,8200}$/.test(request))
    return fail(400, "Ugyldig godkjenningsforespørsel.");
  return authorization(
    new URLSearchParams(Buffer.from(request, "base64url").toString()),
  );
}
type RecordBase = {
  site: Site;
  user: string;
  version: string;
  client: string;
  resource: string;
  expires: number;
};
type Code = RecordBase & { redirect: string; challenge: string };
function storeKey(type: string, value: string) {
  return "session:oauth:" + type + ":" + digest(value);
}
export async function issueCode(
  site: Site,
  grant: { id: string; version: string },
  a: ReturnType<typeof authorization>,
) {
  const code = randomBytes(32).toString("base64url"),
    k = storeKey("code", code);
  const record: Code = {
    site,
    user: grant.id,
    version: grant.version,
    client: a.id,
    resource: a.resource,
    expires: Date.now() + 180000,
    redirect: a.redirect,
    challenge: a.challenge,
  };
  const body = JSON.stringify(record);
  await dbOp(site, ["SET", key(site, k), body, "EX", 180], true, (db) => {
    db[k] = body;
    return "OK";
  });
  return code;
}
export async function exchange(
  site: Site,
  params: URLSearchParams,
  auth: string | null,
  currentGrant: (
    site: Site,
    user: string,
    client: string,
  ) => Promise<{ version: string } | null>,
) {
  let id = params.get("client_id") ?? "",
    secret = params.get("client_secret") ?? "";
  if (auth?.startsWith("Basic ")) {
    const basic = Buffer.from(auth.slice(6), "base64").toString(),
      split = basic.indexOf(":");
    if (split < 1) return fail(401, "Ugyldig klientinnlogging.");
    if (id && id !== basic.slice(0, split)) return fail(401, "Ulik klient-ID.");
    id = basic.slice(0, split);
    secret = basic.slice(split + 1);
  }
  const c = client(id),
    expected = Buffer.from(c.secretHash, "hex"),
    actual = Buffer.from(digest(secret), "hex");
  if (
    !secret ||
    expected.length !== actual.length ||
    !timingSafeEqual(expected, actual)
  )
    return fail(401, "Ugyldig klientinnlogging.");
  const isRefresh = params.get("grant_type") === "refresh_token";
  if (!isRefresh && params.get("grant_type") !== "authorization_code")
    return fail(400, "Ukjent grant_type.");
  const raw = params.get(isRefresh ? "refresh_token" : "code") ?? "";
  if (!/^[\w-]{43}$/.test(raw)) return fail(400, "Ugyldig kode.");
  const consumed = storeKey(isRefresh ? "refresh" : "code", raw),
    encoded = await getText(site, consumed);
  if (!encoded) return fail(400, "Koden finnes ikke eller er brukt.");
  const r = JSON.parse(encoded) as Code;
  if (
    r.client !== id ||
    r.site !== site ||
    r.resource !== builtin()?.resource ||
    r.expires < Date.now() ||
    (params.has("resource") && params.get("resource") !== r.resource)
  )
    return fail(400, "Ugyldig kode.");
  if ((await currentGrant(site, r.user, r.client))?.version !== r.version)
    return fail(400, "Tillatelsen er tilbakekalt.");
  if (!isRefresh) {
    const verifier = params.get("code_verifier") ?? "";
    if (
      !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) ||
      params.get("redirect_uri") !== r.redirect ||
      createHash("sha256").update(verifier).digest("base64url") !== r.challenge
    )
      return fail(400, "PKCE eller returadressen er ugyldig.");
  }
  const token = "bk_at_" + randomBytes(32).toString("base64url"),
    refresh = randomBytes(32).toString("base64url");
  const data = {
    site: r.site,
    client: r.client,
    user: r.user,
    version: r.version,
    resource: r.resource,
  };
  const access = JSON.stringify({ ...data, expires: Date.now() + 3600000 });
  const until = isRefresh ? r.expires : Date.now() + 12 * 3600000;
  const renewal = JSON.stringify({ ...data, expires: until }),
    refreshTtl = Math.max(1, Math.ceil((until - Date.now()) / 1000));
  const keys = [
    consumed,
    storeKey("access", token),
    storeKey("refresh", refresh),
  ];
  const lua =
    "if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end; redis.call('DEL',KEYS[1]); redis.call('SET',KEYS[2],ARGV[2],'EX',3600); redis.call('SET',KEYS[3],ARGV[3],'EX',ARGV[4]); return 1";
  const ok = await dbOp(
    site,
    [
      "EVAL",
      lua,
      3,
      ...keys.map((k) => key(site, k)),
      encoded,
      access,
      renewal,
      refreshTtl,
    ],
    true,
    (db) => {
      if (db[consumed] !== encoded) return 0;
      delete db[consumed];
      db[keys[1]] = access;
      db[keys[2]] = renewal;
      return 1;
    },
  );
  if (!ok) return fail(400, "Koden er allerede brukt.");
  return {
    access_token: token,
    refresh_token: refresh,
    expires_in: 3600,
    token_type: "Bearer",
    scope: SCOPE,
  };
}
export async function readAccess(site: Site, token: string) {
  const config = builtin();
  if (!config) return null;
  const record = await getText(site, storeKey("access", token));
  if (!record) return null;
  const r = JSON.parse(record) as RecordBase;
  const clients: Client[] = JSON.parse(
    process.env.BK_ASSISTANT_CLIENTS ?? "[]",
  );
  if (!clients.some((c) => c.id === r.client)) return null;
  return r.site === site &&
    r.resource === config.resource &&
    r.expires > Date.now()
    ? r
    : null;
}
