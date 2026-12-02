import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  addEditorAccount, changeEditorAccess, editorAccountForLogin, editorConfig,
  listEditorAccounts, supabaseEditor,
} from "../lib/cms/editor-accounts";
import type { Editor } from "../lib/cms/auth";

test("CMS-tilgang krever administrator og følger kontoens gjeldende tildeling", async (t) => {
  const adminId = randomUUID();
  const legacyId = randomUUID();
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
    grant_role: null as string | null, revision: null as string | null,
  });
  const owner = account(adminId, "admin@example.com", true);
  const legacy = account(legacyId, "skribent@example.com", true);
  const existing = account(existingId, "allerede@example.com", true);
  const accounts = [owner, legacy, existing];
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
    assert.equal(body.p_scope, "preview:kirke");
    if (input.pathname === "/rest/v1/rpc/bk_cms_editor_accounts") {
      return Response.json(accounts.filter((person) => body.p_email
        ? person.email === body.p_email
        : (!body.p_id || person.id === body.p_id) &&
          (person.grant_role || body.p_legacy_ids.includes(person.id))));
    }
    assert.equal(input.pathname, "/rest/v1/rpc/bk_cms_set_editor_access");
    assert.equal(body.p_actor, adminId);
    const person = accounts.find((entry) => entry.id === body.p_id);
    if (!person || person.revision !== body.p_revision) return Response.json(false);
    person.grant_role = body.p_role;
    person.revision = randomUUID();
    return Response.json(true);
  });

  const admin = (await supabaseEditor("kirke", adminId))!;
  const writer = (await supabaseEditor("kirke", legacyId))!;
  assert.equal(admin.manageUsers, true);
  assert.equal(writer.role, "writer");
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
  await assert.rejects(addEditorAccount("kirke", admin, email, "writer"), { status: 409 });
  const cfg = editorConfig("kirke")!;
  assert.equal((await editorAccountForLogin(cfg, "kirke", email))?.confirmed, false);
  assert.equal(await supabaseEditor("kirke", newId), null);
  const newAccount = accounts.find((entry) => entry.id === newId)!;
  newAccount.confirmed = true;
  const publisher: Editor = (await supabaseEditor("kirke", newId))!;
  assert.equal(publisher.role, "publisher");
  assert.equal(publisher.manageUsers, false);
  assert.equal((await listEditorAccounts("kirke", admin)).length, 3);
  assert.equal(await supabaseEditor("kirke", existingId), null);
  await addEditorAccount("kirke", admin, existing.email, "writer");
  assert.equal((await supabaseEditor("kirke", existingId))?.role, "writer");
  assert.equal(authCreates, 1);

  await changeEditorAccess("kirke", admin, legacyId, "disabled", "");
  assert.equal(await supabaseEditor("kirke", legacyId), null);
  assert.equal(await editorAccountForLogin(cfg, "kirke", legacy.email), null);

  await changeEditorAccess("kirke", admin, newId, "disabled", publisher.accessRevision);
  assert.equal(await supabaseEditor("kirke", newId), null);
  await assert.rejects(changeEditorAccess("kirke", admin, newId, "writer", publisher.accessRevision), { status: 409 });
  await changeEditorAccess("kirke", admin, newId, "sermon-publisher", newAccount.revision);
  const restored = await supabaseEditor("kirke", newId);
  assert.equal(restored?.role, "sermon-publisher");
  assert.notEqual(restored?.accessRevision, publisher.accessRevision);
});
