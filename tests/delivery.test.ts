import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleText } from "../components/public/article-text";
import { parseCalendar } from "../lib/calendar-parser";
import { parseByteRange } from "../lib/audio-range";
import { renderFeed } from "../lib/podcast";
import { getSeedItems } from "../lib/seed";
import podcast from "../data/podcast.json";
const ics = (events: string) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Bykirken//test//NO",
    events,
    "END:VCALENDAR",
  ].join("\r\n");
const ve = (...fields: string[]) =>
  ["BEGIN:VEVENT", ...fields, "END:VEVENT"].join("\r\n");
const oslo = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Oslo",
  "BEGIN:DAYLIGHT",
  "DTSTART:19700329T020000",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "DTSTART:19701025T030000",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
].join("\r\n");
test("Søndagsserie holder lokal tid rundt sommertid og tar med flytting én gang", () => {
  const master = ve(
    "UID:s1",
    "SUMMARY:Gudstjeneste",
    "DESCRIPTION:Velkommen til gudstjeneste",
    "DTSTART;TZID=Europe/Oslo:20260322T110000",
    "DTEND;TZID=Europe/Oslo:20260322T130000",
    "RRULE:FREQ=WEEKLY;COUNT=4",
    "EXDATE;TZID=Europe/Oslo:20260405T110000",
  );
  const moved = ve(
    "UID:s1",
    "RECURRENCE-ID;TZID=Europe/Oslo:20260412T110000",
    "SUMMARY:Ny tid",
    "DTSTART;TZID=Europe/Oslo:20260412T120000",
    "DTEND;TZID=Europe/Oslo:20260412T140000",
  );
  const rows = parseCalendar(
    ics([oslo, master, moved].join("\r\n")),
    new Date("2026-03-20"),
  );
  assert.deepEqual(
    rows.map((r) => r.date),
    [
      "2026-03-22T10:00:00.000Z",
      "2026-03-29T09:00:00.000Z",
      "2026-04-12T10:00:00.000Z",
    ],
  );
  assert.equal(new Set(rows.map((r) => r.id)).size, 3);
  assert.deepEqual(rows.map((r) => r.body), Array(3).fill("Velkommen til gudstjeneste"));
});

test("Kalenderbeskrivelsen vises med avsnitt og lenker på arrangementssiden", () => {
  const [item] = parseCalendar(
    ics(
      ve(
        "UID:open",
        "SUMMARY:Åpen kveld",
        "LOCATION:Bykirken",
        'DESCRIPTION:<p>Velkommen\\, alle!</p>\\n<div>Mat &amp; musikk<br><a h',
        ' ref="https://example.org/pamelding">Meld deg på</a></div>',
        "DTSTART:20260410T080000Z",
        "DTEND:20260410T090000Z",
      ),
    ),
    new Date("2026-04-01"),
  );
  assert.equal(item.summary, "Bykirken");
  const markup = renderToStaticMarkup(createElement(ArticleText, { item, locale: "nb" }));
  assert.equal(
    markup,
    '<p>Velkommen, alle!</p><p>Mat &amp; musikk</p><p><a href="https://example.org/pamelding">Meld deg på</a></p>',
  );
});

test("Privat, opptatt, kansellert og avbrutt kalender", () => {
  const fields = ["DTSTART:20260410T080000Z", "DTEND:20260410T090000Z"];
  const data = ics(
    [
      ve("UID:a", "SUMMARY:A", "CLASS:PRIVATE", ...fields),
      ve("UID:b", "SUMMARY:Opptatt", ...fields),
      ve("UID:c", "SUMMARY:C", "STATUS:CANCELLED", ...fields),
    ].join("\r\n"),
  );
  assert.deepEqual(parseCalendar(data, new Date("2026-04-01")), []);
  assert.throws(() => parseCalendar(data.slice(0, -15)));
});
test("Heldag beholder eksklusiv sluttdato", () => {
  const [r] = parseCalendar(
    ics(
      ve(
        "UID:d",
        "SUMMARY:Leir",
        "DESCRIPTION:  To dager sammen\\nTa med sovepose.  ",
        "DTSTART;VALUE=DATE:20260515",
        "DTEND;VALUE=DATE:20260517",
      ),
    ),
    new Date("2026-05-10"),
  );
  assert.equal(r.date, "2026-05-15");
  assert.equal(r.end, "2026-05-17");
  assert.equal(r.body, "To dager sammen\nTa med sovepose.");
});
test("HTTP delvis levering", () => {
  assert.deepEqual(parseByteRange("bytes=4-", 10), { start: 4, end: 9 });
  assert.deepEqual(parseByteRange("bytes=-3", 10), { start: 7, end: 9 });
  assert.equal(parseByteRange("bytes=10-20", 10), false);
  assert.equal(parseByteRange("bytes=0-1,4-5", 10), false);
});
test("Beholder alle gamle RSS-identiteter og opprinnelige enclosure-adresser", () => {
  const items = getSeedItems("kirke"),
    xml = renderFeed(items, []);
  for (const item of podcast.items) {
    assert.ok(xml.includes(">" + item.guid + "</guid>"));
    assert.ok(xml.includes('url="' + item.enclosure + '"'));
  }
  assert.equal((xml.match(/<item>/g) || []).length, podcast.items.length);
  const removed = renderFeed(
    items.filter((i) => i.id !== podcast.items[0].id),
    [],
  );
  assert.ok(!removed.includes(podcast.items[0].guid));
});

test("RSS krediterer taleren fra CMS og bevarer den historiske beskrivelsen", () => {
  const original = podcast.items[0];
  const historical = getSeedItems("kirke").find(i => i.id === original.id)!;
  const audio = "https://example.com/test.mp3";
  const sermon = { ...historical, id: "ny-tale", audio, speaker: "Liv & Per", body: "", summary: "En prøve" };
  const file = { path: "test.mp3", author: "redaktor", label: "Prøve", type: "audio/mpeg", size: 123, url: audio };
  const feed = renderFeed([historical, sermon], [file]);
  assert.ok(feed.includes("<itunes:author>Liv &amp; Per</itunes:author><description>Taler: Liv &amp; Per\n\nEn prøve</description>"));
  assert.ok(feed.includes("<itunes:author>" + historical.speaker + "</itunes:author><description>" + historical.body + "</description>"));
  const withoutSpeaker = renderFeed([{ ...sermon, speaker: " " }], [file]).split("<item>")[1];
  assert.ok(withoutSpeaker.includes("<description>En prøve</description>"));
  assert.ok(!withoutSpeaker.includes("<itunes:author>"));
});
