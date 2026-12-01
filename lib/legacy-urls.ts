import release from "../data/legacy-urls.json";
import type { Site } from "./types";

type MapOfPaths = Record<string, string>;
type LegacyAction =
  { status: 308; destination: string } | { status: 404 | 410 };
const siteAliases: Record<Site, MapOfPaths> = {
  kirke: {
    "/program": "/kalender",
    "/neste-hendelser": "/kalender",
    "/welcome": "/?lang=en",
    "/podcast": "/taler",
    "/contact": "/om-oss",
    "/kontakt": "/om-oss",
    "/gi": "/gi-en-gave",
    "/wp-sitemap.xml": "/sitemap.xml",
    "/sitemap_index.xml": "/sitemap.xml",
  },
  skole: {
    "/soknadskjema": "/pamelding",
    "/velkommen-til-bykirken-kulturskole": "/",
    "/kontakt": "/kontakt-oss",
    "/vilkar-og-planer": "/vilkar",
    "/kurstilbud/musikkproduksjon-innforingskurs":
      "/kurstilbud/musikkproduksjon-innforinskurs",
    "/kurstilbud/musikkproduksjon-innføringskurs":
      "/kurstilbud/musikkproduksjon-innforinskurs",
    "/wp-sitemap.xml": "/sitemap.xml",
    "/sitemap_index.xml": "/sitemap.xml",
  },
};
const retiredChurchTests = new Set(["/taletest", "/kalendertestelvanto"]);

function lookup(table: MapOfPaths, key: string) {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

/** Resolve only public, same-site destinations. Keep queries away from file routes. */
export function legacyAction(
  site: Site,
  input: string,
  query: URLSearchParams,
): LegacyAction | null {
  let path: string;
  try {
    path = decodeURI(input).normalize("NFC").replace(/\/+$/, "") || "/";
  } catch {
    return { status: 404 };
  }
  const map = release[site];
  let destination: string | undefined;
  if (path === "/" || path === "/index.php") {
    const selectors = ["p", "page_id", "attachment_id", "s", "sermon"].filter(
      (k) => query.has(k),
    );
    if (
      selectors.length > 1 ||
      selectors.some((k) => query.getAll(k).length !== 1)
    )
      return { status: 404 };
    const selector = selectors[0];
    if (selector === "s") {
      const q = new URLSearchParams({ q: query.get("s")!.slice(0, 180) });
      destination = "/sok?" + q;
    } else if (selector === "sermon") {
      const slug = query.get(selector)!;
      const candidate = "/taler/" + slug;
      if (
        site === "kirke" &&
        slug &&
        !slug.includes("/") &&
        Object.values(map.posts).includes(candidate)
      )
        destination = candidate;
      else return { status: 404 };
    } else if (selector) {
      const id = query.get(selector)!;
      if (!/^[1-9]\d{0,12}$/.test(id)) return { status: 404 };
      destination =
        selector === "attachment_id"
          ? lookup(map.attachments, id)
          : lookup(map.posts, id);
      if (!destination) return { status: 404 };
    } else if (path === "/index.php") destination = "/";
    else return null;
  } else {
    if (site === "kirke" && retiredChurchTests.has(path))
      return { status: 410 };
    destination = lookup(map.files, path) || lookup(siteAliases[site], path);
    if (
      !destination &&
      site === "kirke" &&
      path.startsWith("/sermon-overview/")
    ) {
      const candidate = path.replace(/^\/sermon-overview\//, "/taler/");
      if (Object.values(map.posts).includes(candidate)) destination = candidate;
    }
  }
  if (!destination || destination === path) return null;
  if (
    query.get("lang") === "en" &&
    !destination.includes("lang=") &&
    !/\.[a-z0-9]+$/i.test(destination)
  )
    destination += (destination.includes("?") ? "&" : "?") + "lang=en";
  return { status: 308, destination };
}
