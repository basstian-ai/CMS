import assert from "node:assert/strict";
import test from "node:test";
import {
  eventWhen,
  upcoming,
  fold,
  mediaUrl,
  localUrl,
} from "../components/public/content";
import type { ContentItem } from "../lib/types";

const allDay: ContentItem = {
  id: "event1",
  kind: "event",
  site: "kirke",
  path: "/kalender/test",
  title: "Samling",
  summary: "",
  body: "",
  date: "2026-05-15",
  end: "2026-05-17",
};
test("Heldag viser siste besøksdag og går ut ved lokal midnatt", () => {
  const label = eventWhen(allDay, "nb");
  assert.match(label, /15\. mai/);
  assert.match(label, /16\. mai/);
  assert.doesNotMatch(label, /17\. mai|02:00/);
  assert.deepEqual(upcoming([allDay], Date.parse("2026-05-16T21:59:00Z")), [
    allDay,
  ]);
  assert.deepEqual(upcoming([allDay], Date.parse("2026-05-16T22:00:00Z")), []);
});
test("Tidsbestemt samling gjengis i Oslo-tid på engelsk", () => {
  assert.match(
    eventWhen(
      { date: "2026-03-29T09:00:00Z", end: "2026-03-29T11:00:00Z" },
      "en",
    ),
    /11:00.*13:00/,
  );
});
test("Kalenderoversikten viser beskrivelsen og tekstlenker direkte under arrangementet", async (t) => {
  t.mock.method(Date, "now", () => Date.parse("2026-05-14T12:00:00Z"));
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { Directory } = await import("../components/public/directory");
  const items = [
    {
      ...allDay,
      summary: "Bykirken",
      body: "Bykirken\nTa med sovepose.\n[Meld deg på](https://example.org/pamelding).",
    },
    { ...allDay, id: "event2", path: "/kalender/test-2", title: "Søndagssamling" },
  ];
  const markup = renderToStaticMarkup(createElement(Directory, {
    data: { site: "kirke", items },
    path: "/kalender",
    locale: "nb",
    query: {},
  }));
  assert.match(markup, /href="\/kalender\/test"/);
  assert.match(
    markup,
    /<p lang="nb">Bykirken<\/p><div class="bk-calendar-description" lang="nb"><p>Ta med sovepose\.<\/p><p><a href="https:\/\/example\.org\/pamelding">Meld deg på<\/a>\.<\/p><\/div>/,
  );
  assert.equal((markup.match(/class="bk-calendar-description"/g) || []).length, 1);
});
test("Norsk søk, språklenker og tillatte medier", () => {
  assert.equal(fold("Ærlig bønn på Ås"), "aerlig bonn pa as");
  assert.equal(localUrl("/sok?q=kor", "en"), "/sok?q=kor&lang=en");
  assert.equal(mediaUrl("javascript:alert(1)"), undefined);
  assert.equal(mediaUrl("//example.com/file.mp3"), undefined);
  assert.equal(mediaUrl("mailto:test@example.invalid"), undefined);
  assert.equal(
    mediaUrl("/images/stories/media/test.mp3"),
    "/images/stories/media/test.mp3",
  );
});

test("datovelgeren viser samme Oslo-dag som nyheten", async () => {
  const { editorDate } = await import("../app/admin/labels");
  assert.equal(editorDate("2026-05-14T22:30:00Z"), "2026-05-15");
  assert.equal(editorDate("2026-05-14"), "2026-05-14");
  assert.equal(editorDate(), "");
});

test("Om oss viser portretter fra tillatte bildekilder", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { AboutPeople } = await import("../components/public/about");
  const markup = renderToStaticMarkup(createElement(AboutPeople, {
    locale: "nb",
    people: [
      { group: "Stab", name: "Kari", role: "Redaktør", photo: "/om-oss/kari.webp" },
      { group: "Stab", name: "Ola", role: "Leder", photo: "https://qa.public.blob.vercel-storage.com/approved/ola.webp" },
      { group: "Stab", name: "Per", role: "Frivillig", photo: "https://outside.example.invalid/portrait.webp" },
    ],
  }));
  assert.match(markup, /src="\/om-oss\/kari\.webp"/);
  assert.match(markup, /src="https:\/\/qa\.public\.blob\.vercel-storage\.com\/approved\/ola\.webp"/);
  assert.doesNotMatch(markup, /outside\.example\.invalid/);
  assert.match(markup, /<h4>Per<\/h4>/);
});

test("sideoppsettet grupperer mellomtitler og viser godkjente bilder med alternativ tekst", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ContentPage } = await import("../components/public/content-page");
  const item = {
    ...allDay,
    kind: "page" as const,
    body: "Innledning\n## Program\n![Folk i kaféen](/om-oss/fellesskap.webp)\n## Kafé\nÅpen for alle.\n![Ukjent](https://outside.example.invalid/picture.webp)",
  };
  const props = {
    item,
    locale: "nb" as const,
    contentLocale: "nb" as const,
    breadcrumb: null,
    entryMeta: null,
    audio: null,
    links: [],
    subpages: [],
    contactForm: null,
  };
  const reading = renderToStaticMarkup(createElement(ContentPage, props));
  assert.doesNotMatch(reading, /class="bk-section-card/);
  const sections = renderToStaticMarkup(createElement(ContentPage, {
    ...props,
    item: { ...item, pageLayout: "sections" },
  }));
  assert.match(sections, /<p>Innledning<\/p><div class="bk-section-cards">/);
  assert.match(sections, /<section class="bk-section-card"><h2>Program<\/h2><figure[^>]*><img src="\/om-oss\/fellesskap.webp" alt="Folk i kaféen"/);
  assert.match(sections, /<section class="bk-section-card"><h2>Kafé<\/h2><p>Åpen for alle.<\/p>/);
  assert.doesNotMatch(sections, /outside\.example\.invalid/);
});

test("redaktørens mellomtitler, punktlister og tekstlenker blir publisert i artikkelen", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ArticleText } = await import("../components/public/article-text");
  const item = { ...allDay, body: "## Program\n- Musikk\n- Kafé\nLes [mer om oss](/om-oss)." };
  const markup = renderToStaticMarkup(createElement(ArticleText, { item, locale: "nb" }));
  assert.match(markup, /<h2>Program<\/h2>/);
  assert.match(markup, /<ul><li>Musikk<\/li><li>Kafé<\/li><\/ul>/);
  assert.match(markup, /<a href="\/om-oss">mer om oss<\/a>/);
});
