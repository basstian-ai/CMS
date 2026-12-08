import { createElement, Fragment, type ReactNode } from "react";
import type { Nodes } from "mdast";
import { parseArticle } from "../../lib/markdown";
import { safeUrl, localUrl, publicImage, type PublicItem, type Locale } from "./content";

export function ArticleText({
  item, locale, cards = false, heading = "h2",
}: {
  item: PublicItem;
  locale: Locale;
  cards?: boolean;
  heading?: "h2" | "h3";
}) {
  const { introduction, sections } = parseArticle(item);
  function render(node: Nodes): ReactNode {
    const key = node.position?.start.offset;
    function children() {
      return "children" in node ? node.children.map(render) : null;
    }
    switch (node.type) {
      case "text": case "html": return node.value;
      case "heading": {
        const depth = Math.min(6, Math.max(2, node.depth) + (heading === "h3" ? 1 : 0));
        return createElement("h" + depth, { key }, children());
      }
      case "paragraph": {
        if (node.children.length === 1 && node.children[0].type === "image") {
          const image = render(node.children[0]);
          return image && <figure className="bk-text-image" key={key}>{image}</figure>;
        }
        return <p key={key}>{children()}</p>;
      }
      case "strong": return <strong key={key}>{children()}</strong>;
      case "emphasis": return <em key={key}>{children()}</em>;
      case "blockquote": return <blockquote key={key}>{children()}</blockquote>;
      case "list": {
        const items = node.children.map(child => (
          <li key={child.position?.start.offset}>{child.children.map(block =>
            block.type === "paragraph" && !node.spread && !child.spread
              ? <Fragment key={block.position?.start.offset}>{block.children.map(render)}</Fragment>
              : render(block)
          )}</li>
        ));
        return node.ordered ? <ol key={key} start={node.start ?? 1}>{items}</ol> : <ul key={key}>{items}</ul>;
      }
      case "link": {
        const url = safeUrl(node.url);
        return url ? <a key={key} href={localUrl(url, locale)}>{children()}</a> : <Fragment key={key}>{children()}</Fragment>;
      }
      case "image": {
        const url = item.kind === "page" && publicImage({ image: node.url });
        return url ? <img key={key} src={url} alt={node.alt ?? ""} loading="lazy" decoding="async" /> : null;
      }
      case "break": return <br key={key} />;
      case "thematicBreak": return <hr key={key} />;
      case "inlineCode": return <code key={key}>{node.value}</code>;
      case "code": return <pre key={key}><code>{node.value}</code></pre>;
      default: return null;
    }
  }
  const content = sections.map(section => {
    const key = section.heading.position?.start.offset;
    const nodes = <>{render(section.heading)}{section.blocks.map(render)}</>;
    return cards ? <section key={key} className="bk-section-card">{nodes}</section> : <Fragment key={key}>{nodes}</Fragment>;
  });
  return <>{introduction.map(render)}{cards && sections.length ? <div className="bk-section-cards">{content}</div> : content}</>;
}
