import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { dbOp, getText, key, limit } from "./persistence";
import { supabaseConfig, supabaseHeaders } from "./supabase";
import { fail } from "./model";
import type { Editor } from "./auth";
import type { Site } from "../types";

const pkceCookie = "__Host-bk_editor_pkce";
const pendingCookie = "__Host-bk_editor_mfa";
const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const nonce = /^[\w-]{43}$/;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

function config(site: Site) {
  const ids = (process.env.BK_SUPABASE_EDITOR_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  const sermonIds = (process.env.BK_SUPABASE_SERMON_PUBLISHER_IDS ?? "")
    .split(",").map((id) => id.trim()).filter(Boolean);
  if (site !== "kirke" || (!ids.length && !sermonIds.length)) return null;
  const database = supabaseConfig();
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const origin = process.env.BK_SUPABASE_EDITOR_ORIGIN;
  if (!database || !publicKey || !origin || !/^https:\/\/[^/]+$/.test(origin) || ![...ids, ...sermonIds].every((id) => uuid.test(id)))
    return fail(503, "Supabase-innloggingen er ikke konfigurert.");
  return { ...database, publicKey, origin, ids, sermonIds };
}
type Config = NonNullable<ReturnType<typeof config>>;
type Factor = { id: string; factor_type: string; status: string };
type AuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string;
  banned_until?: string | null;
  factors?: Factor[];
};
type Pending = {
  id: string;
  accessToken: string;
  until: number;
  enrollment?: { id: string; secret: string; image: string };
};

async function request<T>(cfg: Config, path: string, options: {
  access?: string;
  service?: boolean;
  body?: object;
} = {}): Promise<T | null> {
  const apiKey = options.service ? cfg.token : cfg.publicKey;
  const response = await fetch(new URL(path, cfg.url), {
    method: options.body ? "POST" : "GET",
    headers: supabaseHeaders(apiKey, options.access),
    body: options.body && JSON.stringify(options.body),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 429) return fail(429, "Vent litt før du prøver igjen.");
  if (response.status >= 500) return fail(503, "Innloggingstjenesten svarte ikke. Prøv igjen.");
  if (!response.ok) return null;
  return response.json();
}

export async function supabaseEditor(site: Site, id: string): Promise<Editor | null> {
  const cfg = config(site);
  if (!cfg || (!cfg.ids.includes(id) && !cfg.sermonIds.includes(id))) return null;
  const [user, profiles] = await Promise.all([
    request<AuthUser>(cfg, "/auth/v1/admin/users/" + id, { service: true }),
    request<{ role: string }[]>(cfg, "/rest/v1/profiles?select=role&id=eq." + id, { service: true }),
  ]);
  if (user?.id !== id || !user.email || !user.email_confirmed_at ||
      (user.banned_until && Date.parse(user.banned_until) > Date.now())) return null;
  const role = profiles?.[0]?.role;
  if (role === "sermon_publisher" && cfg.sermonIds.includes(id))
    return { id, name: user.email, role: "sermon-publisher", site };
  if (!cfg.ids.includes(id) || (role !== "admin" && role !== "editor")) return null;
  return { id, name: user.email, role: role === "admin" ? "publisher" : "writer", site };
}

function atOrigin(site: Site, requestUrl: string) {
  const cfg = config(site);
  if (!cfg || new URL(requestUrl).origin !== cfg.origin)
    return fail(403, "Åpne innloggingen på nettsidens produksjonsadresse.");
  return cfg;
}

export async function sendEditorLink(site: Site, url: string, email: string, address: string) {
  const cfg = atOrigin(site, url);
  await limit(site, "supabase-login-ip:" + digest(address), 900, 20);
  await limit(site, "supabase-login-email:" + digest(email), 900, 4);
  const ids = new Set([...cfg.ids, ...cfg.sermonIds]);
  const people = await Promise.all(Array.from(ids, (id) => supabaseEditor(site, id)));
  if (!people.some((person) => person?.name.toLowerCase() === email)) return;
  const verifier = randomBytes(32).toString("base64url");
  const callback = new URL("/auth/callback", cfg.origin).href;
  const result = await request<object>(cfg, "/auth/v1/otp?redirect_to=" + encodeURIComponent(callback), {
    body: {
      email,
      create_user: false,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "s256",
    },
  });
  if (!result) return fail(503, "Kunne ikke sende innloggingslenken. Prøv igjen.");
  (await cookies()).set(pkceCookie, verifier, { ...cookieOptions, maxAge: 600 });
}

async function savePending(site: Site, id: string, pending: Pending) {
  const name = "session:supabase-editor:" + digest(id);
  const value = JSON.stringify(pending);
  const ttl = Math.max(1, Math.ceil((pending.until - Date.now()) / 1000));
  await dbOp(site, ["SET", key(site, name), value, "EX", ttl], true, (db) => {
    db[name] = value;
    return "OK";
  });
}

export async function exchangeEditorLink(site: Site, requestUrl: string) {
  const cfg = atOrigin(site, requestUrl);
  const code = new URL(requestUrl).searchParams.get("code");
  const jar = await cookies();
  const verifier = jar.get(pkceCookie)?.value;
  if (!code || code.length > 256 || !verifier || !nonce.test(verifier))
    return fail(401, "Innloggingslenken er ugyldig eller utløpt.");
  jar.set(pkceCookie, "", { ...cookieOptions, maxAge: 0 });
  const session = await request<{ access_token: string; user: AuthUser }>(cfg, "/auth/v1/token?grant_type=pkce", {
    body: { auth_code: code, code_verifier: verifier },
  });
  if (!session?.access_token || !session.user?.id || !(await supabaseEditor(site, session.user.id)))
    return fail(401, "Innloggingslenken er ugyldig eller utløpt.");
  const id = randomBytes(32).toString("base64url");
  await savePending(site, id, { id: session.user.id, accessToken: session.access_token, until: Date.now() + 600_000 });
  jar.set(pendingCookie, id, { ...cookieOptions, maxAge: 600 });
}

async function pendingEditor(site: Site) {
  const id = (await cookies()).get(pendingCookie)?.value;
  if (!id || !nonce.test(id)) return null;
  const raw = await getText(site, "session:supabase-editor:" + digest(id));
  if (!raw) return null;
  const pending = JSON.parse(raw) as Pending;
  return pending.until > Date.now() ? { id, pending } : null;
}

async function verifiedFactor(cfg: Config, pending: Pending) {
  const user = await request<AuthUser>(cfg, "/auth/v1/user", { access: pending.accessToken });
  if (user?.id !== pending.id) return fail(401, "Innloggingen er utløpt. Be om en ny lenke.");
  return user.factors?.find((factor) => factor.factor_type === "totp" && factor.status === "verified" && uuid.test(factor.id));
}

export async function editorMfaMode(site: Site) {
  const cfg = config(site);
  if (!cfg) return null;
  const state = await pendingEditor(site);
  if (!state) return "email";
  return await verifiedFactor(cfg, state.pending) ? "verify" : "enroll";
}

export async function enrollEditorFactor(site: Site, url: string) {
  const cfg = atOrigin(site, url);
  const state = await pendingEditor(site);
  if (!state || !(await supabaseEditor(site, state.pending.id)))
    return fail(401, "Innloggingen er utløpt. Be om en ny lenke.");
  if (await verifiedFactor(cfg, state.pending)) return { alreadyEnrolled: true } as const;
  let enrollment = state.pending.enrollment;
  if (!enrollment) {
    const result = await request<{ id: string; totp: { qr_code: string; secret: string } }>(cfg, "/auth/v1/factors", {
      access: state.pending.accessToken,
      body: { factor_type: "totp", issuer: "Bykirken" },
    });
    if (!result || !uuid.test(result.id) || !result.totp?.qr_code || !result.totp.secret)
      return fail(503, "Kunne ikke sette opp autentiseringsappen. Prøv igjen.");
    enrollment = {
      id: result.id,
      secret: result.totp.secret,
      image: "data:image/svg+xml;base64," + Buffer.from(result.totp.qr_code).toString("base64"),
    };
    await savePending(site, state.id, { ...state.pending, enrollment });
  }
  return { secret: enrollment.secret, image: enrollment.image };
}

export async function verifyEditorFactor(site: Site, url: string, code: string) {
  const cfg = atOrigin(site, url);
  const state = await pendingEditor(site);
  if (!state) return fail(401, "Innloggingen er utløpt. Be om en ny lenke.");
  const person = await supabaseEditor(site, state.pending.id);
  if (!person) return fail(403, "Redaktørtilgangen kan ikke bekreftes.");
  const access = state.pending.accessToken;
  const factor = (await verifiedFactor(cfg, state.pending))?.id ?? state.pending.enrollment?.id;
  if (!factor) return fail(400, "Sett opp autentiseringsappen først.");
  await limit(site, "supabase-mfa:" + digest(state.id), 300, 10);
  const endpoint = "/auth/v1/factors/" + factor;
  const challenge = await request<{ id: string }>(cfg, endpoint + "/challenge", { access, body: {} });
  if (!challenge?.id) return fail(401, "Kunne ikke bekrefte engangskoden.");
  const verified = await request<{ access_token: string }>(cfg, endpoint + "/verify", {
    access,
    body: { challenge_id: challenge.id, code },
  });
  if (!verified?.access_token) return fail(401, "Kontroller koden fra autentiseringsappen.");
  // This JWT comes directly from Supabase's successful MFA Verify response.
  const claims = JSON.parse(Buffer.from(verified.access_token.split(".")[1], "base64url").toString());
  if (claims.aal !== "aal2" || claims.sub !== person.id)
    return fail(401, "Kunne ikke bekrefte tofaktorinnloggingen.");
  const name = "session:supabase-editor:" + digest(state.id);
  const consumed = await dbOp(site, ["DEL", key(site, name)], true, (db) => {
    if (!db[name]) return false;
    delete db[name];
    return true;
  });
  if (!consumed) return fail(401, "Innloggingen er utløpt. Be om en ny lenke.");
  (await cookies()).set(pendingCookie, "", { ...cookieOptions, maxAge: 0 });
  return person;
}
