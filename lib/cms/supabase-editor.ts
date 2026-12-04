import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { dbOp, getText, key, limit } from "./persistence";
import {
  editorConfig, editorAuthRequest, editorAccountForLogin, supabaseEditor, editorIdPattern, type EditorConfig,
} from "./editor-accounts";
import { fail } from "./model";
import type { Site } from "../types";

const pkceCookie = "__Host-bk_editor_pkce";
const pendingCookie = "__Host-bk_editor_mfa";
const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;
const nonce = /^[\w-]{43}$/;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

type Factor = { id: string; factor_type: string; status: string };
type AuthUser = { id: string; factors?: Factor[] };
type Pending = {
  id: string;
  accessToken: string;
  accessRevision?: string;
  until: number;
  enrollment?: { id: string; secret: string; image: string };
};

function atOrigin(site: Site, requestUrl: string) {
  const cfg = editorConfig(site);
  if (!cfg || new URL(requestUrl).origin !== cfg.origin)
    return fail(403, "Åpne innloggingen på nettsidens produksjonsadresse.");
  return cfg;
}

export async function sendEditorLink(site: Site, url: string, email: string, address: string) {
  const cfg = atOrigin(site, url);
  await limit(site, "supabase-login-ip:" + digest(address), 900, 20);
  await limit(site, "supabase-login-email:" + digest(email), 900, 4);
  const account = await editorAccountForLogin(cfg, email);
  if (!account) return;
  const verifier = randomBytes(32).toString("base64url");
  const callback = new URL("/auth/callback", cfg.origin).href;
  // Recovery can verify a new email without enabling public sign-ups in Supabase.
  const endpoint = account.confirmed ? "/auth/v1/otp" : "/auth/v1/recover";
  const result = await editorAuthRequest<object>(cfg, endpoint + "?redirect_to=" + encodeURIComponent(callback), {
    body: {
      email,
      ...(account.confirmed ? { create_user: false } : {}),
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
  const session = await editorAuthRequest<{ access_token: string; user: AuthUser }>(cfg, "/auth/v1/token?grant_type=pkce", {
    body: { auth_code: code, code_verifier: verifier },
  });
  const person = session?.user?.id ? await supabaseEditor(site, session.user.id) : null;
  if (!session?.access_token || !person)
    return fail(401, "Innloggingslenken er ugyldig eller utløpt.");
  const id = randomBytes(32).toString("base64url");
  await savePending(site, id, {
    id: person.id, accessToken: session.access_token,
    accessRevision: person.accessRevision, until: Date.now() + 600_000,
  });
  jar.set(pendingCookie, id, { ...cookieOptions, maxAge: 600 });
}

async function pendingEditor(site: Site) {
  const id = (await cookies()).get(pendingCookie)?.value;
  if (!id || !nonce.test(id)) return null;
  const raw = await getText(site, "session:supabase-editor:" + digest(id));
  if (!raw) return null;
  const pending = JSON.parse(raw) as Pending;
  if (pending.until <= Date.now()) return null;
  const person = await supabaseEditor(site, pending.id);
  return person && person.accessRevision === pending.accessRevision ? { id, pending, person } : null;
}

async function verifiedFactor(cfg: EditorConfig, pending: Pending) {
  const user = await editorAuthRequest<AuthUser>(cfg, "/auth/v1/user", { access: pending.accessToken });
  if (user?.id !== pending.id) return fail(401, "Innloggingen er utløpt. Be om en ny lenke.");
  return user.factors?.find((factor) => factor.factor_type === "totp" && factor.status === "verified" && editorIdPattern.test(factor.id));
}

export async function editorMfaMode(site: Site) {
  const cfg = editorConfig(site);
  if (!cfg) return null;
  const state = await pendingEditor(site);
  if (!state) return "email";
  return await verifiedFactor(cfg, state.pending) ? "verify" : "enroll";
}

export async function enrollEditorFactor(site: Site, url: string) {
  const cfg = atOrigin(site, url);
  const state = await pendingEditor(site);
  if (!state)
    return fail(401, "Innloggingen er utløpt. Be om en ny lenke.");
  if (await verifiedFactor(cfg, state.pending)) return { alreadyEnrolled: true } as const;
  let enrollment = state.pending.enrollment;
  if (!enrollment) {
    const result = await editorAuthRequest<{ id: string; totp: { qr_code: string; secret: string } }>(cfg, "/auth/v1/factors", {
      access: state.pending.accessToken,
      body: { factor_type: "totp", issuer: site === "skole" ? "Bykirken Kulturskole" : "Bykirken" },
    });
    if (!result || !editorIdPattern.test(result.id) || !result.totp?.qr_code || !result.totp.secret)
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
  const person = state.person;
  const access = state.pending.accessToken;
  const factor = (await verifiedFactor(cfg, state.pending))?.id ?? state.pending.enrollment?.id;
  if (!factor) return fail(400, "Sett opp autentiseringsappen først.");
  await limit(site, "supabase-mfa:" + digest(state.id), 300, 10);
  const endpoint = "/auth/v1/factors/" + factor;
  const challenge = await editorAuthRequest<{ id: string }>(cfg, endpoint + "/challenge", { access, body: {} });
  if (!challenge?.id) return fail(401, "Kunne ikke bekrefte engangskoden.");
  const verified = await editorAuthRequest<{ access_token: string }>(cfg, endpoint + "/verify", {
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
