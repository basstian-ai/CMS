import type { MetadataRoute } from "next";
import { getPublicContent } from "../lib/public-data";
import { publicOrigin } from "../lib/site";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { site, items } = await getPublicContent();
  return [
    ...new Set([
      "/",
      "/nyheter",
      "/nettstedskart",
      "/personvern",
      ...(site === "kirke"
        ? ["/kalender", "/taler"]
        : ["/kurstilbud", "/pamelding"]),
      ...items.map((i) => i.path),
    ]),
  ].map((p) => ({ url: new URL(p, publicOrigin()).href }));
}
