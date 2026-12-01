import original from "../data/podcast.json";
import type { ContentItem } from "./types";
import type { MediaRecord } from "./media";
const xml = (value: string | number) =>
  String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(
      /[<>&"']/g,
      (c) =>
        ({
          "<": "&lt;",
          ">": "&gt;",
          "&": "&amp;",
          '"': "&quot;",
          "'": "&apos;",
        })[c]!,
    );
function episodeCredit(item: ContentItem, description: string) {
  const speaker = item.speaker?.trim();
  const firstLine = description.split("\n", 1)[0].trim().replace(/,$/, "");
  if (speaker && firstLine !== speaker && firstLine !== "Taler: " + speaker) {
    description = ["Taler: " + speaker, description].filter(Boolean).join("\n\n");
  }
  return { speaker, description };
}

export function renderFeed(items: ContentItem[], media: MediaRecord[]) {
  const sermons = new Map(
    items.filter((i) => i.kind === "sermon").map((i) => [i.id, i]),
  );
  const rows = original.items.flatMap((r) => {
    const i = sermons.get(r.id);
    if (!i) return [];
    sermons.delete(i.id);
    return [{ ...r, title: i.title, ...episodeCredit(i, i.body || r.description) }];
  });
  for (const i of sermons.values()) {
    // Historiske arkivopptak uten tidligere RSS holdes av abonnentlisten.
    const file = media.find(
      (m) =>
        m.url && m.url === i.audio && m.type === "audio/mpeg" && m.size > 0,
    );
    if (file && i.date)
      rows.push({
        id: i.id,
        title: i.title,
        ...episodeCredit(i, i.body || i.summary),
        guid: "urn:bykirken:episode:" + i.id,
        isPermaLink: false,
        pubDate: new Date(i.date).toUTCString(),
        type: file.type,
        length: file.size,
        duration: "",
        link: "https://www.bykirken.no" + i.path,
        enclosure:
          "https://www.bykirken.no/lyd/" + encodeURIComponent(i.id) + ".mp3",
      });
  }
  const c = original.channel;
  rows.sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate));
  const children = rows
    .map(
      (i) =>
        `<item><title>${xml(i.title)}</title>${i.speaker ? "<itunes:author>" + xml(i.speaker) + "</itunes:author>" : ""}<description>${xml(i.description)}</description><guid isPermaLink="${i.isPermaLink}">${xml(i.guid)}</guid><pubDate>${xml(i.pubDate)}</pubDate><enclosure url="${xml(i.enclosure)}" type="${xml(i.type)}" length="${i.length}"/>${i.link ? "<link>" + xml(i.link) + "</link>" : ""}${i.duration ? "<itunes:duration>" + xml(i.duration) + "</itunes:duration>" : ""}<itunes:episodeType>full</itunes:episodeType></item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${xml(c.title)}</title><link>${xml(c.link)}</link><description>${xml(c.description)}</description><language>${xml(c.language)}</language><itunes:author>${xml(c.author)}</itunes:author><itunes:image href="${xml(c.image.replace("http:", "https:"))}"/><itunes:category text="${xml(c.category)}"><itunes:category text="${xml(c.subcategory)}"/></itunes:category><itunes:type>episodic</itunes:type><atom:link href="https://www.bykirken.no/images/stories/media/bykirken.xml" rel="self" type="application/rss+xml"/>${children}</channel></rss>`;
}
