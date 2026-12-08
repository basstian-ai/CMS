import type { getPublicContent } from "@/lib/public-data";
import { defaultMenuFor, flyoutExtrasFor } from "../../lib/site-sections";

export type PublicData = Pick<
  Awaited<ReturnType<typeof getPublicContent>>,
  "site" | "items"
> & { calendarCheckedAt?: string };
export type PublicItem = PublicData["items"][number];
export type Site = PublicData["site"];
export type Query = Record<string, string | string[] | undefined>;
export type Locale = "nb" | "en";

export function queryValue(query: Query, key: string) {
  const entry = query[key];
  return (Array.isArray(entry) ? entry[0] : entry) || "";
}

export function localUrl(path: string, locale: Locale) {
  if (locale === "nb" || !path.startsWith("/") || path.startsWith("//"))
    return path;
  const url = new URL(path, "https://local.invalid");
  url.searchParams.set("lang", "en");
  return url.pathname + url.search + url.hash;
}

export function normalized(path: string) {
  try {
    return decodeURI(path).normalize("NFC").replace(/\/+$/, "") || "/";
  } catch {
    return path;
  }
}

export function safeUrl(value: string | undefined) {
  if (!value || value.includes("\\") || /[\x00-\x1f]/.test(value))
    return undefined;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const url = new URL(value);
    if (
      ["https:", "mailto:", "tel:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return value;
    if (url.protocol === "http:" && !url.username && !url.password)
      return value;
  } catch {
    /* Ignore invalid imported URLs. */
  }
  return undefined;
}

export function menuFor(site: Site, item?: Pick<PublicItem, "links" | "flyoutLinks" | "hideMainMenu">) {
  const defaults = defaultMenuFor(site);
  const extras = flyoutExtrasFor(site);
  const translations = [...defaults, ...extras];
  function entries(links: PublicItem["links"]) {
    return links?.filter((link) => safeUrl(link.url)).map(({ url, label }) => [
      url,
      label,
      translations.find(([address]) => normalized(address) === normalized(url))?.[2] ?? label,
    ]);
  }
  const main = entries(item?.links);
  const links = item?.hideMainMenu ? [] : main?.length ? main : defaults;
  return { links, flyoutLinks: entries(item?.flyoutLinks) ?? [...links, ...extras] };
}

export function mediaUrl(value: string | undefined) {
  const url = safeUrl(value);
  if (!url || /^(?:mailto|tel):/.test(url)) return undefined;
  // Article images are served from same-site public assets. Audio may use the old HTTPS origin.
  return url.startsWith("http://") ? url.replace(/^http:/, "https:") : url;
}

export function publicImage(item: Pick<PublicItem, "image">) {
  const image = mediaUrl(item.image);
  if (!image) return undefined;
  if (image.startsWith("/")) return image;
  const host = new URL(image).hostname;
  if (
    host.endsWith(".public.blob.vercel-storage.com") ||
    [
      "www.bykirken.no",
      "bykirken.no",
      "www.bykirkenkulturskole.no",
      "bykirkenkulturskole.no",
    ].includes(host)
  )
    return image;
  return undefined;
}

export function dated(
  date: string | undefined,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "long",
    year: "numeric",
  },
) {
  if (!date || Number.isNaN(Date.parse(date))) return "";
  return new Intl.DateTimeFormat(locale === "nb" ? "nb-NO" : "en-GB", {
    timeZone: "Europe/Oslo",
    ...options,
  }).format(new Date(date));
}

export function newest(items: PublicItem[], kind: PublicItem["kind"]) {
  return items
    .filter((item) => item.kind === kind)
    .sort(
      (a, b) =>
        (b.date || "").localeCompare(a.date || "") ||
        a.path.localeCompare(b.path),
    );
}

const dateOnly = (date?: string) => !!date && /^\d{4}-\d{2}-\d{2}$/.test(date);
const osloDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" });
export function eventWhen(
  item: Pick<PublicItem, "date" | "end">,
  locale: Locale,
) {
  const { date, end } = item;
  if (!date) return "";
  if (dateOnly(date)) {
    const start = dated(date, locale, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const lastDate =
      end && dateOnly(end) && end > date
        ? new Date(Date.parse(end) - 86400000).toISOString().slice(0, 10)
        : date;
    const range =
      lastDate > date
        ? " – " +
          dated(lastDate, locale, {
            day: "numeric",
            month: "long",
            year: "numeric",
          })
        : "";
    return start + range + " · " + (locale === "nb" ? "Hele dagen" : "All day");
  }
  const startText = dated(date, locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
  if (
    !end ||
    !Number.isFinite(Date.parse(end)) ||
    !Number.isFinite(Date.parse(date))
  )
    return startText;
  const sameDay =
    osloDay.format(new Date(date)) === osloDay.format(new Date(end));
  return (
    startText +
    " – " +
    dated(
      end,
      locale,
      sameDay
        ? { hour: "2-digit", minute: "2-digit" }
        : { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" },
    )
  );
}
export function upcoming(items: PublicItem[], now = Date.now()) {
  const today = osloDay.format(new Date(now));
  return items
    .filter((item) => {
      if (item.kind !== "event" || !item.date) return false;
      if (dateOnly(item.date))
        return item.end ? item.end > today : item.date >= today;
      return Date.parse(item.end || item.date) >= now;
    })
    .sort(
      (a, b) =>
        (a.date || "").localeCompare(b.date || "") ||
        a.path.localeCompare(b.path),
    );
}

export function fold(value: string) {
  return value
    .toLocaleLowerCase("nb")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o");
}

export const sections = {
  "/nyheter": ["Nyheter", "News"],
  "/kalender": ["Kalender", "Calendar"],
  "/taler": ["Taler", "Sermons"],
  "/sok": ["Søk", "Search"],
  "/nettstedskart": ["Nettstedskart", "Site map"],
  "/personvern": ["Personvern", "Privacy"],
} as const;

export function sectionName(path: string, locale: Locale) {
  return sections[path as keyof typeof sections]?.[locale === "nb" ? 0 : 1];
}

export const CONTACT = { kirke: "/om-oss", skole: "/kontakt-oss/" };
export const siteName = (site: Site) =>
  site === "skole" ? "Bykirken Kulturskole" : "Bykirken";
