import { Fragment, type ReactNode } from "react";
import { inlineImagePattern, inlineLinkPattern } from "../../lib/article-text";
import {
  safeUrl,
  localUrl,
  normalized,
  publicImage,
  type PublicItem,
  type Locale,
} from "./content";

function inline(line: string, locale: Locale) {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of line.matchAll(inlineLinkPattern)) {
    const url = safeUrl(match[2]);
    parts.push(
      line.slice(end, match.index),
      url ? (
        <a key={match.index} href={localUrl(url, locale)}>
          {match[1]}
        </a>
      ) : (
        match[1]
      ),
    );
    end = match.index + match[0].length;
  }
  return [...parts, line.slice(end)];
}

export function ArticleText({
  item,
  locale,
  cards = false,
  heading: Heading = "h2",
}: {
  item: PublicItem;
  locale: Locale;
  cards?: boolean;
  heading?: "h2" | "h3";
}) {
  const lines = item.body.split(/\r?\n/).map((line) => line.trim());
  const introduction: ReactNode[] = [];
  const sections: { key: number; title: ReactNode; blocks: ReactNode[] }[] = [];
  const legacyHeadings = normalized(item.path) === "/vare-laerere";
  let blocks = introduction;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (
      !line ||
      line === item.summary ||
      line.toLowerCase() === item.title.toLowerCase()
    )
      continue;
    const figure = item.kind === "page" && inlineImagePattern.exec(line);
    if (figure) {
      const image = publicImage({ image: figure[2] });
      if (image) {
        blocks.push(
          <figure className="bk-text-image" key={i}>
            <img src={image} alt={figure[1]} loading="lazy" decoding="async" />
          </figure>,
        );
      }
    } else if (line.startsWith("- ")) {
      const bullets = [];
      do {
        bullets.push(<li key={i}>{inline(lines[i].slice(2), locale)}</li>);
        i++;
      } while (lines[i]?.startsWith("- "));
      blocks.push(<ul key={i - 1}>{bullets}</ul>);
      i--;
    } else if (line.startsWith("## ") || (legacyHeadings && line.includes(" | "))) {
      const title = line.startsWith("## ") ? line.slice(3) : line;
      blocks = [];
      sections.push({ key: i, title: inline(title, locale), blocks });
    } else {
      blocks.push(<p key={i}>{inline(line, locale)}</p>);
    }
  }
  return (
    <>
      {introduction}
      {cards && sections.length > 0 ? (
        <div className="bk-section-cards">
          {sections.map(({ key, title, blocks }) => (
            <section key={key} className="bk-section-card">
              <Heading>{title}</Heading>
              {blocks}
            </section>
          ))}
        </div>
      ) : sections.map(({ key, title, blocks }) => (
        <Fragment key={key}>
          <Heading>{title}</Heading>
          {blocks}
        </Fragment>
      ))}
    </>
  );
}
