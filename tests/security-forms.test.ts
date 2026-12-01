import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LoginForm from "../app/admin/login/form";
import SupabaseLoginForm from "../app/admin/login/supabase-form";
import { ContactForm } from "../components/public/contact-form";
import { POST as login } from "../app/api/editor/login/route";
import { POST as editorLogin } from "../app/api/editor/supabase/route";
import { POST as contact } from "../app/api/contact/route";

test("Innlogging og kontakt sender POST til en fast adresse også før JavaScript starter", () => {
  const forms = [
    ...[true, false].map(report => ({
      element: createElement(LoginForm, { report }), action: "/api/editor/login",
    })),
    ...(["email", "enroll", "verify"] as const).map(mode => ({
      element: createElement(SupabaseLoginForm, { mode }), action: "/api/editor/supabase",
    })),
    ...[true, false].map(english => ({
      element: createElement(ContactForm, { english, deliveryEnabled: true }), action: "/api/contact",
    })),
  ];
  for (const { element, action } of forms) {
    const html = renderToStaticMarkup(element);
    const form = html.match(/<form\b[^>]*>/)?.[0] || "";
    assert.match(form, /\bmethod="post"/i);
    assert.ok(form.includes('action="' + action + '"'));
    assert.doesNotMatch(html, /\sform(?:action|method)=/i);
  }
});

for (const [path, post] of [
  ["/api/editor/login", login], ["/api/editor/supabase", editorLogin], ["/api/contact", contact],
] as const) {
  test(path + " gir trygg beskjed ved vanlig skjemainnsending", async () => {
    const origin = "https://test.invalid";
    const req = new Request(origin + path, {
      method: "POST", headers: { Origin: origin }, body: new URLSearchParams({ message: "syntetisk-testverdi" }),
    });
    const response = await post(req);
    assert.equal(response.status, 415);
    assert.match(response.headers.get("Cache-Control") || "", /no-store/);
    assert.match(response.headers.get("Content-Type") || "", /text\/plain/);
    assert.equal(response.headers.get("Location"), null);
    assert.equal(req.bodyUsed, false);
    const text = await response.text();
    assert.match(text, /Aktiver JavaScript/);
    assert.doesNotMatch(text, /syntetisk-testverdi/);
  });
}
