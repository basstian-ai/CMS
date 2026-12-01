import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { getSeedItems } from "../lib/seed";
import maps from "../data/legacy-urls.json";
import { legacyAction } from "../lib/legacy-urls";
import { contactDraft } from "../components/public/contact-draft";

const at = (site: "kirke" | "skole", url: string) => {
  const parsed = new URL(url, "https://example.invalid");
  return legacyAction(site, parsed.pathname, parsed.searchParams);
};
test("Alle klarerte WordPress-ID-er treffer sitt kanoniske mål på riktig nettsted", () => {
  for (const site of ["kirke", "skole"] as const) {
    const ids = new Set(getSeedItems(site).map((i) => i.path));
    for (const [id, target] of Object.entries(maps[site].posts)) {
      assert.ok(ids.has(target));
      assert.deepEqual(at(site, "/?p=" + id), {
        status: 308,
        destination: target,
      });
      assert.deepEqual(at(site, "/index.php?page_id=" + id), {
        status: 308,
        destination: target,
      });
      assert.equal(at(site, target), null);
    }
    for (const [path, target] of Object.entries(maps[site].files)) {
      assert.ok(existsSync("public" + target));
      assert.deepEqual(
        at(site, path),
        path === target ? null : { status: 308, destination: target },
      );
      assert.equal(at(site, target), null);
    }
  }
});
test("Historiske menylenker, ulike domener, pensjonerte testsider og ukjente ruter", () => {
  assert.deepEqual(at("kirke", "/program/"), {
    status: 308,
    destination: "/kalender",
  });
  assert.deepEqual(at("skole", "/program/"), null);
  assert.deepEqual(at("skole", "/soknadskjema/?lang=en"), {
    status: 308,
    destination: "/pamelding?lang=en",
  });
  assert.deepEqual(at("kirke", "/taletest/"), { status: 410 });
  for (const url of [
    "/?p=0",
    "/?p=999999",
    "/?p=1&p=2",
    "/?p=4&page_id=5",
    "/?attachment_id=99999",
  ]) {
    assert.deepEqual(at("kirke", url), { status: 404 });
  }
  assert.equal(at("kirke", "/images/stories/media/bykirken.xml"), null);
  assert.equal(at("kirke", "/ukjent"), null);
  assert.equal(at("skole", "/kurstilbud/musikklek/"), null);
});
test("Utkast beholder tekst og avsender, og fyller bare intendert mottaker", () => {
  const fields = {
    name: "Siri",
    email: "test@example.invalid",
    subject: "Musikk & sang",
    message: "Hei!\nEn hilsen.",
  };
  const draft = new URL(
    contactDraft("mailto:kontakt@example.invalid", fields, false)!,
  );
  assert.equal(draft.pathname, "kontakt@example.invalid");
  assert.equal(draft.searchParams.get("subject"), fields.subject);
  assert.ok(draft.searchParams.get("body")?.includes(fields.message));
  assert.ok(draft.searchParams.get("body")?.includes(fields.name));
  assert.ok(draft.searchParams.get("body")?.includes(fields.email));
  assert.equal(
    contactDraft("https://example.invalid", fields, false),
    undefined,
  );
});
