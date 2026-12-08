import { fromMarkdown } from "mdast-util-from-markdown";
import type { Heading, Nodes, RootContent } from "mdast";
import type { ContentItem } from "./types";
import { normalized, publicImage, safeUrl } from "../components/public/content";

export type MarkdownItem = Pick<ContentItem, "body" | "title" | "summary" | "kind" | "path">;
export type MarkdownSection = { heading: Heading; blocks: RootContent[] };
type Warning = { line: number; message: string };

function walk(node: Nodes, visit: (node: Nodes) => void) {
  visit(node);
  if ("children" in node) for (const child of node.children) walk(child, visit);
}

export function nodeText(node: Nodes): string {
  if ("value" in node) return node.value;
  if (node.type === "image") return node.alt ?? "";
  return "children" in node ? node.children.map(nodeText).join("") : "";
}

// Imported articles use a new paragraph on every unindented line. Keep that
// boundary while letting CommonMark handle nested lists, quotes and inlines.
export function markdownBlocks(body: string) {
  const blocks: RootContent[] = [];
  let start = 0, firstLine = 1, previous = "", fence = "";
  function parse(end: number) {
    if (end === start) return;
    const tree = fromMarkdown(body.slice(start, end), {
      extensions: [{ disable: { null: ["definition", "setextUnderline"] } }],
    });
    for (const node of tree.children) {
      walk(node, child => {
        if (!child.position) return;
        for (const point of [child.position.start, child.position.end]) {
          point.line += firstLine - 1;
          if (point.offset !== undefined) point.offset += start;
        }
      });
      blocks.push(node);
    }
  }
  let offset = 0, lineNumber = 1;
  for (const match of body.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/g)) {
    if (!match[0]) break;
    const line = match[0].trimEnd();
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (!fence && previous && line && !/^(?:\s|>|[-+*]\s|\d{1,9}[.)]\s)/.test(line)) {
      parse(offset);
      start = offset;
      firstLine = lineNumber;
    }
    if (marker && !fence) fence = marker;
    else if (fence && marker?.startsWith(fence) && line.trim() === marker) fence = "";
    previous = line;
    offset += match[0].length;
    lineNumber++;
  }
  parse(body.length);
  return blocks;
}

export function usesSectionCards(item: Pick<ContentItem, "kind" | "site" | "path" | "pageLayout">) {
  return item.kind === "page" && (item.pageLayout === "sections" ||
    (!item.pageLayout && item.site === "kirke" && normalized(item.path) === "/om-oss"));
}

export function parseArticle(item: MarkdownItem) {
  const introduction: RootContent[] = [];
  const sections: MarkdownSection[] = [];
  const warnings: Warning[] = [];
  let blocks = introduction;
  function warn(node: Nodes, message: string) {
    warnings.push({ line: node.position?.start.line ?? 1, message });
  }
  for (let node of markdownBlocks(item.body)) {
    const source = item.body.slice(node.position?.start.offset, node.position?.end.offset).trim();
    if (source === item.summary || source.toLowerCase() === item.title.toLowerCase()) continue;
    if (node.type === "paragraph" && normalized(item.path) === "/vare-laerere" && source.includes(" | ")) {
      node = { ...node, type: "heading", depth: 2 };
    }
    walk(node, child => {
      if (child.type === "html") warn(child, "HTML vises som tekst.");
      if (child.type === "heading" && child.depth === 1) warn(child, "Sidetittelen er H1. Bruk ## for en seksjon.");
      if (child.type === "link" && !safeUrl(child.url)) warn(child, "Lenkeadressen kan ikke vises.");
      if (child.type === "image" && (item.kind !== "page" || !publicImage({ image: child.url }))) {
        warn(child, "Bildet kan ikke vises her.");
      }
      if (child.type === "text" && /^\s*\|?\s*:?-+:?\s*\|/m.test(child.value)) {
        warn(child, "Markdown-tabeller vises som tekst.");
      }
      if (child.type === "text" && /^\[[^\]]+\]:\s/.test(child.value)) {
        warn(child, "Referanselenker vises som tekst. Bruk [tekst](adresse).");
      }
    });
    if (node.type === "heading" && node.depth === 2) {
      blocks = [];
      sections.push({ heading: node, blocks });
    } else {
      blocks.push(node);
    }
  }
  return { introduction, sections, warnings };
}

export function formatReport(item: MarkdownItem, cards: boolean) {
  const { sections, warnings } = parseArticle(item);
  return {
    layout: cards ? "sections" : "reading",
    sections: sections.map(({ heading, blocks }) => ({
      title: nodeText(heading),
      subheadings: blocks.filter(node => node.type === "heading").map(nodeText),
    })),
    warnings,
  };
}

// Use the same parsed destinations for rendering, approval and withdrawal.
export function markdownMedia(body: string) {
  const refs: Extract<Nodes, { type: "link" | "image" }>[] = [];
  if (/[<\[]/.test(body)) {
    for (const block of markdownBlocks(body)) walk(block, node => {
      if (node.type === "link" || node.type === "image") refs.push(node);
    });
  }
  return refs;
}
