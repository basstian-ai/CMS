import kirke from "../data/kirke.json";
import skole from "../data/skole.json";
import type { ContentItem, Site } from "./types";
export function getSeedItems(site: Site): ContentItem[] {
  return structuredClone((site === "skole" ? skole : kirke) as ContentItem[]);
}
