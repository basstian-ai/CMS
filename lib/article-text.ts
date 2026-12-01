export const inlineLinkPattern = /\[([^\[\]\n]+)\]\(([^()\s]+)\)/g;

export function inlineUrls(text: string) {
  return Array.from(text.matchAll(inlineLinkPattern), (match) => match[2]);
}
