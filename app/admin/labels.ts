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
