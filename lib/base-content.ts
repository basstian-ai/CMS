import { createHash } from "node:crypto";
import { getSeedItems } from "./seed";
import type { ContentItem, Site } from "./types";
import { getText, readonlyPreview } from "./cms/persistence";
import youth from "../data/ungdom.json";
import churchAbout from "../data/om-oss.json";

export const oldChurchContactId = "kirke-wp-86";

function applyPageUpdates(site: Site, items: ContentItem[]): ContentItem[] {
  if (site !== "kirke") return items;
  // Behold det kontrollerte importgrunnlaget og de redaksjonelle ID-ene.
  return items
    .filter((item) => item.id !== oldChurchContactId)
    .map((item) => {
      if (item.id === "kirke-wp-700") return { ...item, ...churchAbout };
      if (item.id === "kirke-wp-845") return { ...item, ...youth, pageLayout: "sections" };
      return item;
    });
}

const snapshots = new Map<Site, { id: string; items: ContentItem[] }>();
export async function getBaseContent(site: Site): Promise<ContentItem[]> {
  if (readonlyPreview()) return applyPageUpdates(site, getSeedItems(site));
  const active = await getText(site, "base:active");
  if (!active) return applyPageUpdates(site, getSeedItems(site));
  let entry = snapshots.get(site);
  if (entry?.id !== active) {
    // Den lokale, ferdigbygde kopien kan brukes når den har samme innholdshash.
    let items = getSeedItems(site);
    const digest = (v: string) => createHash("sha256").update(v).digest("hex");
    if (digest(JSON.stringify(items)) !== active) {
      const raw = await getText(site, "base:release:" + active);
      if (!raw || digest(raw) !== active)
        throw new Error("Feil i innholdsgrunnlaget");
      items = JSON.parse(raw);
    }
    entry = { id: active, items: applyPageUpdates(site, items) };
    snapshots.set(site, entry);
  }
  return structuredClone(entry.items);
}
