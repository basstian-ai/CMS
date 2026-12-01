export const inlineLinkPattern = /\[([^\[\]\n]+)\]\(([^()\s]+)\)/g;
export const inlineImagePattern = new RegExp("^!" + inlineLinkPattern.source + "$");

export function inlineUrls(text: string) {
  return Array.from(text.matchAll(inlineLinkPattern), (match) => match[2]);
}
