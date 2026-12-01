import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";

function articleText(node: DefaultTreeAdapterTypes.ChildNode): string {
  if ("value" in node) return node.value;
  if (!("tagName" in node)) return "";

  switch (node.tagName) {
    case "script":
    case "style":
      return "";
    case "br":
      return "\n";
  }

  const text = node.childNodes.map(articleText).join("");
  switch (node.tagName) {
    case "p":
    case "div":
    case "ul":
    case "ol":
      return `\n${text}\n`;
    case "li":
      return `- ${text.trim()}\n`;
    case "a": {
      const href = node.attrs.find((attr) => attr.name === "href")?.value.trim();
      const trimmed = text.trim();
      const label = trimmed.replace(/\s+/g, " ");
      if (!href || !label || /[\[\]]/.test(label) || /\s/.test(href)) return text;
      const url = href.replaceAll("(", "%28").replaceAll(")", "%29");
      return text.replace(trimmed, () => `[${label}](${url})`);
    }
    default:
      return text;
  }
}

export function calendarDescription(description: string) {
  if (!/<\/?[a-z][\w-]*(?:\s[^<>]*|\/?)>/i.test(description)) return description.trim();

  // Google Calendar also exports plain URLs surrounded by angle brackets.
  const html = description.replace(/<(?=https?:\/\/[^<>\s]+>)/gi, "&lt;");
  return parseFragment(html).childNodes.map(articleText).join("").trim();
}
