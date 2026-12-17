import {
  createHash,
  createHmac,
  randomBytes,
  scrypt as deriveKey,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readAccess } from "./oauth-local";
import { sameOrigin } from "../origin";
import { verifyOAuth } from "./oauth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Site } from "../types";
import { CmsError, fail, safeId, type Actor, type Role } from "./model";
import { dbOp, getText, key, limit } from "./persistence";
import { supabaseEditor, usesSchoolEmailLogin } from "./editor-accounts";
const scrypt = promisify(deriveKey);
const cookieName = () =>
  process.env.NODE_ENV === "production"
    ? "__Host-bk_redaksjon"
    : "bk_redaksjon";
const sha = (v: string) => createHash("sha256").update(v).digest("hex");
type AssistantBinding = {
  client: string;
  tokenHash?: string;
  oauthClientId?: string;
  shareIds?: string[];
  analyticsSites?: Site[];
  publishSites?: Site[];
  publishNews?: boolean;
  publishPages?: boolean;
  publishMenu?: boolean;
  withdrawContent?: boolean;
};
type User = {
  oauthSub?: string;
  groups?: Partial<Record<Site, string[]>>;
  id: string;
  name: string;
  password: string;
  totp?: string;
  sites: Partial<Record<Site, Role>>;
  assistants?: AssistantBinding[];
};
export type Editor = Actor & {
  name: string;
  site: Site;
  shareIds?: string[];
  readAnalytics?: boolean;
  manageUsers?: boolean;
  accessRevision?: string;
};
async function users(): Promise<User[]> {
  let raw = process.env.BK_CMS_USERS;
  if (!raw && process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    try {
      raw = await readFile(
        path.resolve(process.env.BK_CMS_LOCAL_DIR ?? ".bk-local", "users.json"),
        "utf8",
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  if (!raw) return [];
  const list = JSON.parse(raw);
  if (
    !Array.isArray(list) ||
    list.some((u) => !u?.id || !u?.password || !u?.sites)
  )
    throw new CmsError(503, "Kontolisten må kontrolleres.");
  return list;
}
function editor(user: User | undefined, site: Site): Editor | null {
  const grant = user?.sites[site];
  if (!user || (grant !== "writer" && grant !== "publisher")) return null;
  return { id: user.id, name: user.name, site, role: "publisher" };
}
export function verifyTotp(
  secret: string,
  code: string,
  now = Date.now(),
): number | null {
  if (!/^\d{6}$/.test(code) || !/^[A-Z2-7]{16,128}$/.test(secret)) return null;
  const bits = Array.from(secret, (c) =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"),
  ).join("");
  const bytes = Buffer.from(
    bits.match(/.{8}/g)!.map((chunk) => parseInt(chunk, 2)),
  );
  const step = Math.floor(now / 30000);
  for (const counter of [step, step - 1, step + 1]) {
    const b = Buffer.alloc(8);
    b.writeBigUInt64BE(BigInt(counter));
    const digest = createHmac("sha1", bytes).update(b).digest(),
      offset = digest[19] & 15;
    const digits = ((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000)
      .toString()
      .padStart(6, "0");
    if (timingSafeEqual(Buffer.from(digits), Buffer.from(code))) return counter;
  }
  return null;
}
export async function login(
  site: Site,
  id: string,
  password: string,
  code: string,
  address: string,
) {
  if (usesSchoolEmailLogin(site))
    return fail(403, "Bruk e-postlenke for å logge inn i Kulturskolens redaksjon.");
  const list = await users();
  if (!list.length) fail(503, "Personlige redaktørkontoer må konfigureres.");
  await limit(site, "login-ip:" + sha(address), 900, 60);
  const user = list.find((u) => u.id === id);
  if (user) await limit(site, "login-user:" + sha(id), 900, 20);
  const [salt, hash] = (
    user?.password ?? "00000000000000000000000000000000:" + "0".repeat(128)
  ).split(":");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hash ?? "", "hex");
  if (
    !user ||
    (!editor(user, site) && !user.groups?.[site]?.includes("reports")) ||
    expected.length !== 64 ||
    !timingSafeEqual(derived, expected)
  )
    return fail(401, "Innloggingen kunne ikke bekreftes.");
  if (
    user.totp ||
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL
  ) {
    const counter = verifyTotp(user.totp ?? "", code);
    if (counter === null) fail(401, "Innloggingen kunne ikke bekreftes.");
    await limit(site, "otp:" + sha(id) + ":" + counter, 120, 1);
  }
  await issueSession(site, { id: user.id, version: sha(JSON.stringify(user)) });
}
type EditorSession =
  | { id: string; version: string; kind?: undefined }
  | { id: string; kind: "supabase"; accessRevision?: string };

async function issueSession(site: Site, session: EditorSession) {
  const token = randomBytes(32).toString("base64url"),
    k = "session:" + sha(token),
    ttl = 8 * 3600;
  const record = JSON.stringify({
    ...session,
    until: Date.now() + ttl * 1000,
  });
  await dbOp(site, ["SET", key(site, k), record, "EX", ttl], true, (db) => {
    db[k] = record;
    return "OK";
  });
  (await cookies()).set(cookieName(), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ttl,
  });
}
export async function issueSupabaseEditorSession(person: Editor) {
  await issueSession(person.site, {
    id: person.id, kind: "supabase", accessRevision: person.accessRevision,
  });
}
async function readSession(site: Site): Promise<(EditorSession & { until: number }) | null> {
  const token = (await cookies()).get(cookieName())?.value;
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  const raw = await getText(site, "session:" + sha(token));
  if (!raw) return null;
  const rec = JSON.parse(raw) as EditorSession & { until: number };
  return rec.until > Date.now() ? rec : null;
}
async function localUser(rec: EditorSession | null): Promise<User | null> {
  if (!rec || rec.kind === "supabase") return null;
  const u = (await users()).find((x) => x.id === rec.id);
  return u && sha(JSON.stringify(u)) === rec.version ? u : null;
}
export async function currentEditor(site: Site): Promise<Editor | null> {
  const rec = await readSession(site);
  if (rec?.kind === "supabase") {
    const person = await supabaseEditor(site, rec.id);
    return person?.accessRevision === rec.accessRevision ? person : null;
  }
  return usesSchoolEmailLogin(site) ? null : editor((await localUser(rec)) ?? undefined, site);
}
export async function activePublisher(site: Site, id: string) {
  const legacyPublisher = !usesSchoolEmailLogin(site) &&
    editor((await users()).find((u) => u.id === id), site)?.role === "publisher";
  return legacyPublisher || (await supabaseEditor(site, id))?.role === "publisher";
}
export async function reportMember(site: Site) {
  const u = await localUser(await readSession(site));
  return u?.groups?.[site]?.includes("reports")
    ? { id: u.id, canWrite: u.sites[site] === "publisher" }
    : null;
}
export async function requireEditor(site: Site) {
  const user = await currentEditor(site);
  if (!user) redirect("/admin/login");
  return user;
}
export async function logout(site: Site) {
  const jar = await cookies(),
    token = jar.get(cookieName())?.value;
  if (token && /^[\w-]{43}$/.test(token)) {
    const k = "session:" + sha(token);
    await dbOp(site, ["DEL", key(site, k)], true, (db) => {
      delete db[k];
      return 1;
    });
  }
  jar.delete(cookieName());
}
// Keep the opt-in separate so enabling corrections never replaces the secret account list.
function canEditNews(site: Site, user: User, binding: AssistantBinding) {
  const grants = process.env.BK_CMS_NEWS_EDITORS?.split(",").map(entry => entry.trim());
  if (!grants?.length || !safeId(user.id) || !safeId(binding.client) ||
      user.id.includes(":") || binding.client.includes(":")) return false;
  return grants.includes([site, user.id, binding.client].join(":"));
}

function publishingGrants(site: Site, user: User, binding: AssistantBinding) {
  // Bindings created before site selection granted direct actions on kirke only.
  const sites = binding.publishSites === undefined ? ["kirke"] : binding.publishSites;
  if (user.sites[site] !== "publisher" || !Array.isArray(sites) || !sites.includes(site)) return {};
  return {
    ...(binding.publishNews === true && { publishNews: true }),
    ...(binding.publishNews === true && canEditNews(site, user, binding) && { editNews: true }),
    ...(binding.publishPages === true && { publishPages: true }),
    ...(binding.publishMenu === true && { publishMenu: true }),
    ...(binding.withdrawContent === true && { withdrawContent: true }),
  };
}

function assistantGrants(site: Site, user: User, binding: AssistantBinding) {
  return {
    shareIds: binding.shareIds ?? [],
    readAnalytics: Array.isArray(binding.analyticsSites) && binding.analyticsSites.includes(site),
    ...publishingGrants(site, user, binding),
  };
}

function grantVersion(site: Site, user: User, binding: AssistantBinding) {
  // Require fresh OAuth consent only for the client receiving the new permission.
  return sha(JSON.stringify(publishingGrants(site, user, binding).editNews ?
    [user, site, binding.client, "editNews"] : user));
}

export async function localGrant(site: Site, id: string, clientId: string) {
  const user = (await users()).find((u) => u.id === id);
  const binding = user?.assistants?.find((a) => a.oauthClientId === clientId);
  if (!user || !binding || !editor(user, site)) return null;
  return {
    id: user.id,
    version: grantVersion(site, user, binding),
    ...assistantGrants(site, user, binding),
  };
}
export async function assistant(
  site: Site,
  header: string | null,
): Promise<Editor> {
  if (
    !header?.startsWith("Bearer ") ||
    header.length < 47 ||
    header.length > 16000
  )
    return fail(401, "Gyldig personlig assistentnøkkel kreves.");
  const digest = sha(header.slice(7));
  const local = header.slice(7).startsWith("bk_at_")
    ? await readAccess(site, header.slice(7))
    : null;
  const claims =
    header.slice(7).split(".").length === 3
      ? await verifyOAuth(header.slice(7))
      : null;
  for (const u of await users()) {
    const permission = u.assistants?.find(
        (a) =>
          a.tokenHash === digest ||
          Boolean(
            local &&
            local.user === u.id &&
            local.client === a.oauthClientId &&
            local.version === grantVersion(site, u, a),
          ) ||
          Boolean(
            claims &&
            u.oauthSub === claims.sub &&
            a.oauthClientId === claims.client,
          ),
      ),
      person = editor(u, site);
    if (person && permission) {
      await limit(site, "assistant:" + digest, 60, 60);
      return {
        ...person,
        role: "writer",
        client: permission.client,
        ...assistantGrants(site, u, permission),
      };
    }
  }
  return fail(401, "Ugyldig eller tilbakekalt nøkkel.");
}
export function requireOrigin(req: Request) {
  if (!sameOrigin(req)) fail(403, "Ugyldig opprinnelse.");
}
