import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleText } from "../components/public/article-text";
import { getBaseContent } from "../lib/base-content";
import { markdownMedia, parseArticle } from "../lib/markdown";
import type { ContentItem } from "../lib/types";

const item: ContentItem = { id: "test", site: "kirke", kind: "page", title: "Test", summary: "", path: "/test", body: "" };
function markup(body: string) {
  return renderToStaticMarkup(createElement(ArticleText, { item: { ...item, body }, cards: true, locale: "nb" }));
}

test("ungdomssiden viser begge teamene i PaCE Teams-kortet", async () => {
  const page = (await getBaseContent("kirke")).find(item => item.path === "/ungdom")!;
  const html = markup(page.body);
  const card = html.match(/<section class="bk-section-card"><h2>PaCE Teams<\/h2>(.*?)<\/section>/s)?.[1];
  assert.ok(card);
  assert.match(card, /<h3>Media-teamet<\/h3>.*<h3>Lovsangsteamet<\/h3>/s);
  assert.match(html, /<p>1\. Korinterbrev 9,24–27<\/p>/);
  assert.doesNotMatch(html, /<h2>(Media-teamet|Lovsangsteamet)/);
});

test("Markdown beholder avsnitt, overskriftsnivå, uttrykk og lister", () => {
  const html = markup("## Team\n### Media\n#### Foto\n##### Rolle\n###### Utstyr\n**Fet og *kursiv***\nNeste linje\n> Et sitat\n\n1. Først\n2. Så [mer](/mer)");
  assert.match(html, /<h3>Media<\/h3><h4>Foto<\/h4><h5>Rolle<\/h5><h6>Utstyr<\/h6>/);
  assert.match(html, /<p><strong>Fet og <em>kursiv<\/em><\/strong><\/p><p>Neste linje<\/p>/);
  assert.match(html, /<blockquote><p>Et sitat<\/p><\/blockquote>/);
  assert.match(html, /<ol[^>]*><li>Først<\/li><li>Så <a href="\/mer">mer<\/a><\/li><\/ol>/);
});

test("formateringsvarsler har opprinnelige linjenumre og HTML vises som tekst", () => {
  const body = "Innledning\r\n## Team\r\n\r\n<table>\r\n\r\n| --- | --- |";
  assert.deepEqual(parseArticle({ ...item, body }).warnings.map(w => w.line), [4, 6]);
  assert.match(markup(body), /&lt;table&gt;/);
});

test("mediekontrollen finner samme Markdown-lenker som leseren ser", () => {
  const body = 'Hei\n[**Åpne**](https://example.org/a_(b) "Fil") og <https://example.org/x>';
  const refs = markdownMedia(body);
  assert.deepEqual(refs.map(n => n.url), ["https://example.org/a_(b)", "https://example.org/x"]);
  assert.equal(body.slice(refs[0].position!.start.offset, refs[0].position!.end.offset), '[**Åpne**](https://example.org/a_(b) "Fil")');
});
