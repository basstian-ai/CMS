export const statusLabels: Record<string, string> = {
  scheduled: "Planlagt",
  draft: "Kladd",
  review: "Til godkjenning",
  published: "Publisert",
  withdrawn: "Avpublisert",
  discarded: "Kladd forkastet",
};
export const kindLabels: Record<string, string> = {
  page: "Side",
  post: "Nyhet",
  sermon: "Tale",
  event: "Samling",
};
export function shownTime(date: string) {
  return new Intl.DateTimeFormat("nb-NO", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Oslo",
  }).format(new Date(date));
}

const osloDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" });
export function editorDate(value?: string) {
  if (!value || /^\d{4}-\d{2}-\d{2}$/.test(value)) return value ?? "";
  return Number.isFinite(Date.parse(value))
    ? osloDate.format(new Date(value))
    : "";
}
