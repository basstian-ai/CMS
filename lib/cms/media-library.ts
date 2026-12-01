import { mediaList } from "../media";
import { defaultPeople } from "../people";
import type { ContentItem, Site } from "../types";

export type LibraryFile = { url: string; label: string; type: string };

export async function editorFiles(
  site: Site,
  base: ContentItem[],
): Promise<LibraryFile[]> {
  const files = new Map<string, LibraryFile>();
  function addImage(url: string | undefined, label: string) {
    if (url && /^\/(?:artikler|om-oss|brand)\/[\w.-]+\.webp$/.test(url)) {
      files.set(url, { url, label, type: "image/webp" });
    }
  }
  addImage(
    site === "kirke" ? "/brand/bykirken.webp" : "/brand/kulturskolen.webp",
    "Forsidebilde",
  );
  for (const item of base) addImage(item.image, item.title);
  if (site === "kirke") {
    for (const person of defaultPeople) addImage(person.photo, person.name);
  }
  for (const f of await mediaList(site)) {
    if (f.url && f.approvedBy && !f.retiredBy) {
      files.set(f.url, { url: f.url, label: f.label, type: f.type });
    }
  }
  return Array.from(files.values()).sort((a, b) =>
    a.label.localeCompare(b.label, "nb"),
  );
}
