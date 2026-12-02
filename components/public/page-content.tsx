import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicContent } from "@/lib/public-data";
import { publicOrigin } from "@/lib/site";
import { analyticsEnabled } from "@/lib/site-analytics";
import { PublicAnalytics } from "./analytics";
import { Enrolment } from "./enrolment";
import { Home } from "./home";
import { Frame } from "./frame";
import { Directory } from "./directory";
import { Article, Privacy } from "./article";
import {
  localUrl,
  normalized,
  queryValue,
  sectionName,
  siteName,
  type Locale,
  type PublicData,
  type Query,
} from "./content";

function content(available: PublicData, path: string, query: Query) {
  const requested = normalized(path);
  const explicitEnglish = requested.startsWith("/en/");
  const locale: Locale =
    explicitEnglish || queryValue(query, "lang") === "en" ? "en" : "nb";
  const url = explicitEnglish ? requested.slice(3) : requested;
  const data = {
    ...available,
    items: available.items.filter(
      (i) => !normalized(i.path).startsWith("/en/"),
    ),
  };
  const original = data.items.find((i) => normalized(i.path) === url);
  const translation =
    original && available.items.find((i) => normalized(i.path) === "/en" + url);
  if (explicitEnglish && !translation) notFound();
  const translated = locale === "en" && !!translation;
  const current = translated
    ? {
        ...original!,
        title: translation!.title,
        summary: translation!.summary,
        body: translation!.body,
        pageLayout: translation!.pageLayout ?? original!.pageLayout,
        links: translation!.links ?? original!.links,
      }
    : original;
  const section =
    data.site === "skole" && url === "/pamelding"
      ? locale === "en"
        ? "Enrolment"
        : "Påmelding"
      : data.site === "skole" && ["/taler", "/kalender"].includes(url)
        ? undefined
        : sectionName(url, locale);
  if (url !== "/" && !section && !current) notFound();
  return {
    data,
    locale,
    url,
    current,
    section,
    translated,
    hasTranslation: !!translation,
  };
}

export async function pageMetadata(
  path: string,
  query: Query,
): Promise<Metadata> {
  const { data, current, section, locale, url, translated, hasTranslation } =
    content(await getPublicContent(), path, query);
  const name = siteName(data.site);
  const title = url === "/" ? name : section || current!.title;
  const description =
    current?.summary ||
    (data.site === "kirke"
      ? "Bykirken i Tønsberg. Se kalenderen, hør taler og finn fellesskapet ditt."
      : "Bykirken Kulturskole i Tønsberg. Utforsk kurstilbud, undervisning, priser og påmelding.");
  const origin = publicOrigin();
  const page = queryValue(query, "page");
  const canonical =
    origin +
    localUrl(
      url +
        (page && /^\d+$/.test(page) && Number(page) > 1 ? "?page=" + page : ""),
      locale,
    );
  const filtered =
    url === "/sok" ||
    ["q", "speaker", "year"].some((k) => queryValue(query, k));
  return {
    title: url === "/" ? { absolute: title } : title,
    description,
    icons: {
      icon: "/brand/bykirken-32x32.png",
      apple: "/brand/bykirken-180x180.png",
    },
    alternates: {
      canonical: translated ? origin + "/en" + url : canonical,
      languages: hasTranslation
        ? { nb: origin + url, en: origin + "/en" + url }
        : undefined,
    },
    robots: filtered ? { index: false, follow: true } : undefined,
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: name,
      type: current?.kind === "post" ? "article" : "website",
      locale: locale === "nb" ? "nb_NO" : "en_GB",
      images: [
        origin +
          (data.site === "kirke"
            ? "/brand/bykirken.webp"
            : "/brand/kulturskolen.webp"),
      ],
    },
  };
}

export async function PublicPage({
  path,
  query,
}: {
  path: string;
  query: Query;
}) {
  return (
    <SitePage available={await getPublicContent()} path={path} query={query} />
  );
}

export function SitePage({
  available,
  path,
  query,
  preview = false,
}: {
  available: PublicData;
  path: string;
  query: Query;
  preview?: boolean;
}) {
  const { data, current, section, url, locale, translated } = content(
    available,
    path,
    query,
  );
  let view;
  if (url === "/") view = <Home data={data} locale={locale} />;
  else if (url === "/personvern" && !current)
    view = <Privacy data={data} locale={locale} />;
  else if (url === "/pamelding" && data.site === "skole" && !current)
    view = <Enrolment locale={locale} />;
  else if (section && !["/personvern", "/pamelding"].includes(url))
    view = <Directory data={data} path={url} locale={locale} query={query} />;
  else
    view = (
      <Article
        data={data}
        item={current!}
        locale={locale}
        contentLocale={translated ? "en" : "nb"}
        preview={preview}
      />
    );
  const page = (
    <Frame data={data} locale={locale} path={url} query={query}>
      {view}
    </Frame>
  );
  return !preview && analyticsEnabled() ? <PublicAnalytics>{page}</PublicAnalytics> : page;
}
