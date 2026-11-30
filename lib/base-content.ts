import { createHash } from "node:crypto";
import { getSeedItems } from "./seed";
import type { ContentItem, Site } from "./types";
import { getText, readonlyPreview } from "./cms/persistence";
const snapshots = new Map<Site, { id: string; items: ContentItem[] }>();
export async function getBaseContent(site: Site): Promise<ContentItem[]> {
  if (readonlyPreview()) return getSeedItems(site);
  const active = await getText(site, "base:active");
  if (!active) return getSeedItems(site);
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
    entry = { id: active, items };
    snapshots.set(site, entry);
  }
  return structuredClone(entry.items);
}
