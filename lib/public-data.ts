import { cache } from "react";
import { getPublishedItems } from "./cms/store";
import { getSite } from "./site";
import { readCalendar } from "./calendar";
export type { ContentItem, Site } from "./types";
export const getPublicContent = cache(async () => {
  const site = getSite();
  const [items, calendar] = await Promise.all([
    getPublishedItems(site),
    site === "kirke" ? readCalendar() : null,
  ]);
  return {
    site,
    items: items.concat(calendar?.items || []),
    calendarCheckedAt: calendar?.checkedAt,
  };
});
