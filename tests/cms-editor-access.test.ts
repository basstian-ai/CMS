import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  addEditorAccount, changeEditorAccess, editorAccountForLogin, editorConfig,
  listEditorAccounts, supabaseEditor,
} from "../lib/cms/editor-accounts";
import { activePublisher, login, type Editor } from "../lib/cms/auth";

test("CMS-tilgang krever administrator og følger kontoens gjeldende tildeling", async (t) => {
  const adminId = randomUUID();
  const legacyId = randomUUID();
  const schoolAdminId = randomUUID();
  const oldSchoolId = "gammel-skolekonto";
  const newId = randomUUID();
  const existingId = randomUUID();
  const email = "ny@example.com";
  const env = {
    BK_DATABASE: "supabase",
    SUPABASE_URL: "https://test.supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    BK_SUPABASE_EDITOR_ORIGIN: "https://test.example.com",
    BK_SUPABASE_EDITOR_IDS: adminId + "," + legacyId,
    BK_SUPABASE_SERMON_PUBLISHER_IDS: "",
    BK_SUPABASE_SCHOOL_ADMIN_IDS: schoolAdminId,
    BK_CMS_USERS: JSON.stringify([{
      id: oldSchoolId, name: "Gammel skolekonto", password: "test", sites: { skole: "publisher" },
    }]),
    BK_CMS_MANAGE_USERS: "1",
    VERCEL_ENV: "preview",
  };
  const savedEnv = Object.keys(env).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of savedEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const account = (id: string, address: string, confirmed: boolean) => ({
    id, email: address, confirmed, banned: false,
  });
  const owner = account(adminId, "admin@example.com", true);
  const schoolOwner = account(schoolAdminId, "skoleadmin@example.com", true);
  const legacy = account(legacyId, "skribent@example.com", true);
  const existing = account(existingId, "allerede@example.com", true);
  const accounts = [owner, schoolOwner, legacy, existing];
  const grants = new Map<string, { grant_role: string; revision: string }>();
  let authCreates = 0;
  t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get("apikey"), env.SUPABASE_SECRET_KEY);
    switch (input.pathname) {
      case "/rest/v1/profiles":
        return Response.json([{ role: input.searchParams.get("id") === "eq." + adminId ? "admin" : "editor" }]);
      case "/auth/v1/admin/users":
        assert.deepEqual(JSON.parse(String(init.body)), { email, email_confirm: false });
        authCreates++;
        accounts.push(account(newId, email, false));
        return Response.json({ id: newId });
    }
    const body = JSON.parse(String(init.body));
    assert.ok(["preview:kirke", "preview:skole"].includes(body.p_scope));
    if (input.pathname === "/rest/v1/rpc/bk_cms_editor_accounts") {
      const records = accounts.map((person) => ({
        ...person,
        ...(grants.get(body.p_scope + ":" + person.id) ?? { grant_role: null, revision: null }),
      }));
      return Response.json(records.filter((person) => body.p_email
        ? person.email === body.p_email
        : (!body.p_id || person.id === body.p_id) &&
          (person.grant_role || body.p_legacy_ids.includes(person.id))));
    }
    assert.equal(input.pathname, "/rest/v1/rpc/bk_cms_set_editor_access");
    assert.equal(body.p_actor, body.p_scope === "preview:kirke" ? adminId : schoolAdminId);
    assert.ok(accounts.some((entry) => entry.id === body.p_id));
    const key = body.p_scope + ":" + body.p_id;
    if ((grants.get(key)?.revision ?? null) !== body.p_revision) return Response.json(false);
    grants.set(key, { grant_role: body.p_role, revision: randomUUID() });
    return Response.json(true);
  });

  const admin = (await supabaseEditor("kirke", adminId))!;
  const writer = (await supabaseEditor("kirke", legacyId))!;
  assert.equal(admin.manageUsers, true);
  assert.equal(writer.role, "publisher");
  assert.equal(writer.accessRevision, undefined);

  await assert.rejects(addEditorAccount("kirke", writer, email, "publisher"), { status: 403 });
  await assert.rejects(listEditorAccounts("kirke", writer), { status: 403 });
  await assert.rejects(changeEditorAccess("kirke", null, legacyId, "disabled", ""), { status: 403 });
  await assert.rejects(changeEditorAccess("kirke", admin, adminId, "disabled", ""), { status: 403 });
  await assert.rejects(addEditorAccount("kirke", admin, email, "administrator"), { status: 422 });
  await assert.rejects(addEditorAccount("skole", admin, email, "publisher"), { status: 403 });
  assert.equal(authCreates, 0);

  await addEditorAccount("kirke", admin, "  NY@example.com ", "publisher");
  assert.equal(authCreates, 1);
  await assert.rejects(addEditorAccount("kirke", admin, email, "writer"), { status: 422 });
  const cfg = editorConfig("kirke")!;
  assert.equal((await editorAccountForLogin(cfg, email))?.confirmed, false);
  assert.equal(await supabaseEditor("kirke", newId), null);
  const newAccount = accounts.find((entry) => entry.id === newId)!;
  newAccount.confirmed = true;
  const publisher: Editor = (await supabaseEditor("kirke", newId))!;
  assert.equal(publisher.role, "publisher");
  assert.equal(publisher.manageUsers, false);
  assert.equal((await listEditorAccounts("kirke", admin)).length, 3);
  assert.equal(await supabaseEditor("kirke", existingId), null);
  grants.set("preview:kirke:" + existingId, { grant_role: "writer", revision: randomUUID() });
  assert.equal((await supabaseEditor("kirke", existingId))?.role, "publisher");
  assert.equal(authCreates, 1);

  await changeEditorAccess("kirke", admin, legacyId, "disabled", "");
  assert.equal(await supabaseEditor("kirke", legacyId), null);
  assert.equal(await editorAccountForLogin(cfg, legacy.email), null);

  await changeEditorAccess("kirke", admin, newId, "disabled", publisher.accessRevision);
  assert.equal(await supabaseEditor("kirke", newId), null);
  await assert.rejects(changeEditorAccess("kirke", admin, newId, "publisher", publisher.accessRevision), { status: 409 });
  grants.set("preview:kirke:" + newId, { grant_role: "sermon-publisher", revision: randomUUID() });
  const restored = await supabaseEditor("kirke", newId);
  assert.equal(restored?.role, "publisher");
  assert.notEqual(restored?.accessRevision, publisher.accessRevision);

  const schoolCfg = editorConfig("skole")!;
  const schoolAdmin = (await supabaseEditor("skole", schoolAdminId))!;
  assert.equal(schoolAdmin.manageUsers, true);
  assert.equal(await supabaseEditor("kirke", schoolAdminId), null);
  assert.equal(await supabaseEditor("skole", adminId), null);
  assert.equal(await editorAccountForLogin(schoolCfg, owner.email), null);
  assert.equal(await editorAccountForLogin(schoolCfg, legacy.email), null);
  assert.equal(await editorAccountForLogin(schoolCfg, existing.email), null);
  await assert.rejects(listEditorAccounts("kirke", schoolAdmin), { status: 403 });
  assert.deepEqual((await listEditorAccounts("skole", schoolAdmin)).map(({ id }) => id), [schoolAdminId]);
  await assert.rejects(addEditorAccount("skole", schoolAdmin, existing.email, "sermon-publisher"), { status: 422 });

  await addEditorAccount("skole", schoolAdmin, existing.email, "publisher");
  assert.equal(grants.get("preview:skole:" + existingId)?.grant_role, "publisher");
  assert.equal(authCreates, 1);
  assert.equal((await editorAccountForLogin(schoolCfg, existing.email))?.role, "publisher");
  const schoolPublisher = (await supabaseEditor("skole", existingId))!;
  assert.equal(schoolPublisher.role, "publisher");
  assert.equal(schoolPublisher.manageUsers, false);
  assert.equal(await activePublisher("skole", existingId), true);
  existing.banned = true;
  assert.equal(await supabaseEditor("skole", existingId), null);
  assert.equal(await supabaseEditor("kirke", existingId), null);
  existing.banned = false;
  assert.equal((await supabaseEditor("kirke", existingId))?.role, "publisher");
  assert.deepEqual(new Set((await listEditorAccounts("skole", schoolAdmin)).map(({ id }) => id)),
    new Set([existingId, schoolAdminId]));
  await assert.rejects(changeEditorAccess("skole", schoolAdmin, existingId, "sermon-publisher",
    schoolPublisher.accessRevision), { status: 422 });
  await changeEditorAccess("skole", schoolAdmin, existingId, "disabled", schoolPublisher.accessRevision);
  assert.equal(await editorAccountForLogin(schoolCfg, existing.email), null);
  assert.equal(await supabaseEditor("skole", existingId), null);
  assert.equal(await activePublisher("skole", existingId), false);
  assert.equal((await supabaseEditor("kirke", existingId))?.role, "publisher");

  assert.equal(await activePublisher("skole", oldSchoolId), false);
  await assert.rejects(login("skole", oldSchoolId, "", "", "test"), { status: 403 });
  delete process.env.BK_SUPABASE_SCHOOL_ADMIN_IDS;
  assert.throws(() => editorConfig("skole"), { status: 503 });
  await assert.rejects(login("skole", oldSchoolId, "", "", "test"), { status: 403 });
  delete process.env.BK_CMS_MANAGE_USERS;
  assert.equal(editorConfig("skole"), null);
  assert.equal(await activePublisher("skole", oldSchoolId), true);
});
