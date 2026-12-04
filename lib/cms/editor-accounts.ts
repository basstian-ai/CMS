import type { Site } from "../types";
import type { Editor } from "./auth";
import { fail } from "./model";
import { supabaseConfig, supabaseHeaders, supabaseRpc, supabaseScope } from "./supabase";

export const editorIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function editorEmail(value: unknown) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (email.length > 254 || !emailPattern.test(email))
    return fail(422, "Skriv inn en gyldig e-postadresse.");
  return email;
}

function configuredIds(value: string | undefined) {
  return (value ?? "").split(",").map((id) => id.trim().toLowerCase()).filter(Boolean);
}

export function usesSchoolEmailLogin(site: Site) {
  return site === "skole" && process.env.BK_CMS_MANAGE_USERS === "1" &&
    Boolean(process.env.BK_SUPABASE_SCHOOL_ADMIN_IDS?.trim());
}

export function editorConfig(site: Site) {
  const manageUsers = process.env.BK_CMS_MANAGE_USERS === "1";
  if (site === "skole" && !usesSchoolEmailLogin(site)) return null;

  const ids = configuredIds(site === "skole"
    ? process.env.BK_SUPABASE_SCHOOL_ADMIN_IDS
    : process.env.BK_SUPABASE_EDITOR_IDS);
  const sermonIds = site === "kirke" ? configuredIds(process.env.BK_SUPABASE_SERMON_PUBLISHER_IDS) : [];
  if (!ids.length && !sermonIds.length) {
    if (site === "skole")
      return fail(503, "Kulturskolen må ha en konfigurert administrator.");
    return null;
  }
  const database = supabaseConfig();
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const origin = process.env.BK_SUPABASE_EDITOR_ORIGIN;
  if (!database || !publicKey || !origin || !/^https:\/\/[^/]+$/.test(origin) || ![...ids, ...sermonIds].every((id) => editorIdPattern.test(id)))
    return fail(503, "Supabase-innloggingen er ikke konfigurert.");
  return { ...database, publicKey, origin, site, ids, sermonIds, manageUsers };
}
export type EditorConfig = NonNullable<ReturnType<typeof editorConfig>>;
export async function editorAuthRequest<T>(cfg: EditorConfig, path: string, options: {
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
  if (response.status >= 500 || (options.service && [401, 403].includes(response.status))) return fail(503, "Innloggingstjenesten svarte ikke. Prøv igjen.");
  if (!response.ok) return null;
  return response.json();
}

const editorRoles = ["writer", "publisher", "sermon-publisher"] as const;
type EditorRole = (typeof editorRoles)[number];
type GrantRole = EditorRole | "disabled";
type AccountRole = GrantRole | "administrator";

type AccountRecord = {
  id: string;
  email: string;
  confirmed: boolean;
  banned: boolean;
  grant_role: GrantRole | null;
  revision: string | null;
};

type EditorAccount = {
  id: string;
  email: string;
  confirmed: boolean;
  banned: boolean;
  role: AccountRole;
  revision: string | null;
};

type AuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string;
  banned_until?: string | null;
};

function environmentIds(cfg: EditorConfig) {
  return [...new Set([...cfg.ids, ...cfg.sermonIds])];
}

async function environmentRole(cfg: EditorConfig, id: string): Promise<AccountRole | null> {
  const editor = cfg.ids.includes(id);
  if (cfg.site === "skole") return editor ? "administrator" : null;
  const sermon = cfg.sermonIds.includes(id);
  if (!editor && !sermon) return null;
  const profiles = await editorAuthRequest<{ role: string }[]>(
    cfg, "/rest/v1/profiles?select=role&id=eq." + id, { service: true },
  );
  if (!profiles) return fail(503, "Kunne ikke kontrollere redaktørrollen.");
  const role = profiles[0]?.role;
  if (editor && role === "admin") return "administrator";
  if (editor && role === "editor") return "writer";
  if (sermon && role === "sermon_publisher") return "sermon-publisher";
  return null;
}

async function legacyAccount(cfg: EditorConfig, id: string): Promise<EditorAccount | null> {
  if (!environmentIds(cfg).includes(id)) return null;
  const [user, role] = await Promise.all([
    editorAuthRequest<AuthUser>(cfg, "/auth/v1/admin/users/" + id, { service: true }),
    environmentRole(cfg, id),
  ]);
  if (user?.id !== id || !user.email || !role) return null;
  return {
    id, email: user.email, role, confirmed: Boolean(user.email_confirmed_at),
    banned: Boolean(user.banned_until && Date.parse(user.banned_until) > Date.now()),
    revision: null,
  };
}

function readAccounts(cfg: EditorConfig, filter: { id?: string; email?: string } = {}) {
  return supabaseRpc<AccountRecord[]>(cfg, "bk_cms_editor_accounts", {
    p_scope: supabaseScope(cfg.site),
    p_legacy_ids: environmentIds(cfg),
    p_id: filter.id ?? null,
    p_email: filter.email ?? null,
  });
}

async function resolveAccount(cfg: EditorConfig, record: AccountRecord): Promise<EditorAccount | null> {
  const configuredRole = await environmentRole(cfg, record.id);
  const role = configuredRole === "administrator" ? configuredRole : record.grant_role ?? configuredRole;
  if (!role) return null;
  return {
    id: record.id, email: record.email, confirmed: record.confirmed, banned: record.banned,
    role, revision: role === "administrator" ? null : record.revision,
  };
}

async function accountById(cfg: EditorConfig, id: string) {
  const [record] = await readAccounts(cfg, { id });
  return record ? resolveAccount(cfg, record) : null;
}

export async function supabaseEditor(site: Site, id: string): Promise<Editor | null> {
  const cfg = editorConfig(site);
  if (!cfg || !editorIdPattern.test(id)) return null;
  const account = cfg.manageUsers
    ? await accountById(cfg, id)
    : await legacyAccount(cfg, id);
  if (!account?.confirmed || account.banned || account.role === "disabled") return null;
  return {
    id, site, name: account.email,
    role: account.role === "administrator" ? "publisher" : account.role,
    manageUsers: cfg.manageUsers && account.role === "administrator",
    accessRevision: account.revision ?? undefined,
  };
}

export async function editorAccountForLogin(cfg: EditorConfig, email: string) {
  if (!cfg.manageUsers) {
    const accounts = await Promise.all(environmentIds(cfg).map((id) => legacyAccount(cfg, id)));
    return accounts.find((account) => account?.confirmed && !account.banned && account.email.toLowerCase() === email);
  }
  const records = await readAccounts(cfg, { email });
  const account = records.length === 1 ? await resolveAccount(cfg, records[0]) : null;
  if (!account || account.banned || account.role === "disabled") return null;
  return account.confirmed || account.revision ? account : null;
}

function managementConfig(site: Site, actor: Editor | null) {
  if (!actor?.manageUsers || actor.site !== site)
    return fail(403, "Du må være administrator for å administrere brukere.");
  const cfg = editorConfig(site);
  if (!cfg?.manageUsers) return fail(403, "Brukeradministrasjon er ikke aktivert.");
  return { cfg, actor };
}

export async function listEditorAccounts(site: Site, actor: Editor) {
  const { cfg } = managementConfig(site, actor);
  const records = await readAccounts(cfg);
  const accounts = await Promise.all(records.map((record) => resolveAccount(cfg, record)));
  return accounts.filter((account) => account !== null)
    .sort((a, b) => a.email.localeCompare(b.email, "nb"));
}

function grantRole(site: Site, value: unknown, allowDisabled: boolean): GrantRole {
  const role = editorRoles.find((role) => role === value);
  if (role && (role !== "sermon-publisher" || site === "kirke")) return role;
  if (value === "disabled" && allowDisabled) return value;
  return fail(422, "Velg en gyldig rolle.");
}

async function saveGrant(
  cfg: EditorConfig, actor: Editor, account: { id: string; email: string }, role: GrantRole, revision: string | null,
) {
  const saved = await supabaseRpc<boolean>(cfg, "bk_cms_set_editor_access", {
    p_scope: supabaseScope(cfg.site), p_id: account.id, p_email: account.email,
    p_role: role, p_revision: revision, p_actor: actor.id,
  });
  if (!saved) return fail(409, "Brukeren er endret. Last inn siden på nytt og prøv igjen.");
}

export async function addEditorAccount(site: Site, actor: Editor | null, emailValue: unknown, roleValue: unknown) {
  const { cfg, actor: administrator } = managementConfig(site, actor);
  const email = editorEmail(emailValue);
  const role = grantRole(site, roleValue, false);
  let records = await readAccounts(cfg, { email });
  if (!records.length) {
    await editorAuthRequest<AuthUser>(cfg, "/auth/v1/admin/users", {
      service: true, body: { email, email_confirm: false },
    });
    // A concurrent request may already have created the Auth account.
    records = await readAccounts(cfg, { email });
  }
  if (records.length !== 1) return fail(422, "Kunne ikke finne en entydig konto for e-postadressen.");
  const record = records[0];
  if (await resolveAccount(cfg, record))
    return fail(409, "Brukeren finnes allerede. Endre tilgangen i brukerlisten.");
  await saveGrant(cfg, administrator, record, role, null);
}

export async function changeEditorAccess(
  site: Site, actor: Editor | null, id: unknown, roleValue: unknown, revision: unknown,
) {
  const { cfg, actor: administrator } = managementConfig(site, actor);
  const role = grantRole(site, roleValue, true);
  if (typeof id !== "string" || !editorIdPattern.test(id) ||
      (revision !== "" && (typeof revision !== "string" || !editorIdPattern.test(revision))))
    return fail(422, "Ugyldig bruker eller tilgang.");
  const account = await accountById(cfg, id);
  if (!account) return fail(404, "Brukeren finnes ikke.");
  if (account.role === "administrator")
    return fail(403, "Administratortilgang endres av driftsansvarlig.");
  const expected = revision || null;
  if (account.revision !== expected)
    return fail(409, "Brukeren er endret. Last inn siden på nytt og prøv igjen.");
  if (role !== account.role) await saveGrant(cfg, administrator, account, role, expected);
}
