import { legacyAction } from "../legacy-urls";
import type { ContentItem, Site } from "../types";
import { canonicalPath, sectionPaths, type Revision } from "./model";

const fixedPages = new Set([
  "/nyheter",
  "/taler",
  "/kalender",
  "/sok",
  "/personvern",
  "/nettstedskart",
]);
const infrastructure =
  /^\/(?:admin|login|api|en|_next|images|auth|lyd|brand|artikler|wp-content|\.well-known|robots\.txt|sitemap\.xml)(?:\/|$)/i;

export function unavailableAddress(site: Site, path: string) {
  const key = canonicalPath(path);
  return (
    !key ||
    infrastructure.test(key) ||
    fixedPages.has(key) ||
    sectionPaths.has(key) ||
    (site === "kirke" && key.startsWith("/kalender/")) ||
    /^\/om-oss\/[^/]+\.webp$/i.test(key) ||
    !!legacyAction(site, path, new URLSearchParams()) ||
    (key !== path && !!legacyAction(site, key, new URLSearchParams()))
  );
}

// The public home and menu use these exact lowercase addresses. Preserve older
// pages created at those addresses before the dashboard had dedicated shortcuts.
export function isSectionPage(item: ContentItem) {
  return item.kind === "page" && sectionPaths.has(item.path.replace(/\/+$/, ""));
}

export function sectionContent(path: string, base: ContentItem[], heads: Revision[]) {
  return heads.find(
    (h) => (h.stage !== "discarded" || h.publishedVersion !== null) &&
      isSectionPage(h.item) && canonicalPath(h.item.path) === path,
  )?.item ?? base.find((i) => isSectionPage(i) && canonicalPath(i.path) === path);
}

export function publishedAddressLocked(
  site: Site,
  seed: ContentItem | undefined,
  history: Revision[],
) {
  if (seed) return true;
  const published = history.find(
    (revision) => revision.stage === "published",
  )?.item;
  return (
    !!published &&
    (isSectionPage(published) || !unavailableAddress(site, published.path))
  );
}

export function suggestedAddress(
  site: Site,
  kind: ContentItem["kind"],
  title: string,
  occupied: ReadonlySet<string>,
) {
  if (!title.trim()) return "";
  const slug =
    title
      .toLowerCase()
      .replaceAll("æ", "ae")
      .replaceAll("ø", "o")
      .replaceAll("å", "a")
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "") || "side";
  const prefix =
    kind === "post" ? "/nyheter/" : kind === "sermon" ? "/taler/" : "/";
  const base = prefix + slug;
  let candidate = base;
  for (
    let suffix = 2;
    occupied.has(canonicalPath(candidate)) ||
    unavailableAddress(site, candidate);
    suffix++
  )
    candidate = base + "-" + suffix;
  return candidate;
}

export function publicDestination(path: string) {
  return sectionPaths.has(path.replace(/\/+$/, "")) ? "/" : path;
}
