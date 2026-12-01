import type { ReactNode } from "react";
import { inlineLinkPattern } from "../../lib/article-text";
import {
  safeUrl,
  localUrl,
  normalized,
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
}: {
  item: PublicItem;
  locale: Locale;
}) {
  const lines = item.body.split(/\r?\n/).map((line) => line.trim());
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (
      !line ||
      line === item.summary ||
      line.toLowerCase() === item.title.toLowerCase()
    )
      continue;
    if (line.startsWith("- ")) {
      const bullets = [];
      do {
        bullets.push(<li key={i}>{inline(lines[i].slice(2), locale)}</li>);
        i++;
      } while (lines[i]?.startsWith("- "));
      blocks.push(<ul key={i - 1}>{bullets}</ul>);
      i--;
    } else if (line.startsWith("## ")) {
      blocks.push(<h2 key={i}>{inline(line.slice(3), locale)}</h2>);
    } else if (
      normalized(item.path) === "/vare-laerere" &&
      line.includes(" | ")
    ) {
      blocks.push(<h2 key={i}>{inline(line, locale)}</h2>);
    } else {
      blocks.push(<p key={i}>{inline(line, locale)}</p>);
    }
  }
  return blocks;
}
