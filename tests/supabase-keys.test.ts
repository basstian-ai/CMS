import assert from "node:assert/strict";
import test from "node:test";
import { supabaseHeaders } from "../lib/cms/supabase";

test("Nye Supabase-nøkler sendes som API-nøkler og brukerøkten sendes separat", () => {
  for (const key of ["sb_secret_example", "sb_publishable_example"]) {
    assert.equal(supabaseHeaders(key).get("apikey"), key);
    assert.equal(supabaseHeaders(key).get("Authorization"), null);
  }
  const session = supabaseHeaders("sb_publishable_example", "example-user-token");
  assert.equal(session.get("apikey"), "sb_publishable_example");
  assert.equal(session.get("Authorization"), "Bearer example-user-token");
  const legacy = supabaseHeaders("legacy.example.key");
  assert.equal(legacy.get("Authorization"), "Bearer legacy.example.key");
});
