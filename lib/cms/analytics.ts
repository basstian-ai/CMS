import { analyticsEnabled, sermonPlaybackEvent } from "../site-analytics";
import type { Site } from "../types";

export const analyticsPresets = {
  "i-dag": "I dag",
  "i-gar": "I går",
  "7-dager": "Siste 7 dager",
  "30-dager": "Siste 30 dager",
} as const;
export const defaultAnalyticsPreset = "30-dager";

const dayMs = 86_400_000;
const historyCheckMs = 7 * dayMs;
const osloDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" });
const osloTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Oslo", hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit",
});

function isoDate(day: number) {
  return new Date(day).toISOString().slice(0, 10);
}

function selectedDay(value: unknown, today: number) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const day = Date.parse(value);
  return Number.isFinite(day) && day <= today && isoDate(day) === value ? day : undefined;
}

function osloMidnight(day: number) {
  // UTC midnight falls before the clock change on Oslo's daylight-saving transition days.
  const [hour, minute, second] = osloTime.format(day).split(":").map(Number);
  return day - ((hour * 60 + minute) * 60 + second) * 1000;
}

export function getAnalyticsPeriod(value?: string | string[], now = Date.now()) {
  const today = Date.parse(osloDate.format(now));
  const day = selectedDay(value, today);
  const selection = typeof value === "string" && (Object.hasOwn(analyticsPresets, value) || day !== undefined)
    ? value : undefined;
  const preset = selection ?? defaultAnalyticsPreset;
  const days = preset === "30-dager" ? 30 : preset === "7-dager" ? 7 : 1;
  // Multi-day views follow the UTC buckets returned by Vercel's daily aggregates.
  const lastDay = days > 1 ? Math.floor(now / dayMs) * dayMs - dayMs
    : day ?? (preset === "i-gar" ? today - dayMs : today);
  const partial = lastDay === today;
  const start = days > 1 ? lastDay - (days - 1) * dayMs : osloMidnight(lastDay);
  const end = days > 1 ? lastDay + dayMs : partial ? now + 1 : osloMidnight(lastDay + dayMs);
  return { selection, date: day === undefined ? undefined : isoDate(day), today: isoDate(today), days, lastDay, partial, start, end };
}

export type AnalyticsPeriod = ReturnType<typeof getAnalyticsPeriod>;

type Data = Record<string, unknown>;

function isData(value: unknown): value is Data {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function count(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

function groupCount(rows: unknown, dimension: string, group: string, metric: string) {
  if (!Array.isArray(rows)) return undefined;
  if (rows.length === 0) return 0;
  const row = rows.filter(isData).find(entry => entry[dimension] === group);
  return row ? count(row[metric]) : undefined;
}

function dailyCounts(rows: unknown, metric: string) {
  if (!Array.isArray(rows)) return undefined;
  const days = new Map<number, number>();
  for (const row of rows) {
    if (!isData(row) || typeof row.timestamp !== "string") return undefined;
    const day = Date.parse(row.timestamp);
    const value = count(row[metric]);
    if (!Number.isFinite(day) || day % dayMs !== 0 || value === undefined || days.has(day))
      return undefined;
    days.set(day, value);
  }
  return days;
}

function previousCount(days: Map<number, number> | undefined, start: number, end: number) {
  if (!days) return undefined;
  let total = 0;
  let hasEarlierActivity = false;
  for (const [day, value] of days) {
    if (day >= start && day < end) total += value;
    if (day >= start - historyCheckMs && day < start && value > 0) hasEarlierActivity = true;
  }
  // Activity before the comparison period helps exclude partial history after activation.
  return hasEarlierActivity ? count(total) : undefined;
}

export async function getSiteAnalytics(site: Site, period = getAnalyticsPeriod()) {
  const token = process.env.BK_ANALYTICS_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  if (!analyticsEnabled() || !token || !projectId) return null;

  const teamId = process.env.BK_ANALYTICS_TEAM_ID;
  const params = { ...(teamId ? { teamId } : {}), projectId };
  const { start, end, lastDay, days } = period;
  const showTrend = days > 1;
  const previousStart = start - days * dayMs;
  const historyStart = previousStart - historyCheckMs;

  async function query(path: string, extra: Record<string, string>, since = start, before = end) {
    const url = new URL("/v1/query/web-analytics/" + path, "https://api.vercel.com");
    url.search = new URLSearchParams({
      ...params,
      since: new Date(since).toISOString(),
      until: new Date(before - 1).toISOString(),
      ...extra,
    }).toString();
    try {
      const response = await fetch(url, {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        const body: unknown = await response.json();
        if (isData(body)) return body.data;
      }
    } catch {
      // Analytics can be unavailable without affecting the editorial dashboard.
    }
    return undefined;
  }

  const sermonFilter = "eventName eq '" + sermonPlaybackEvent + "'";
  const byDay = { by: "day", limit: "100" };
  const [visits, pages, events, daily, visitHistory, eventHistory] = await Promise.all([
    query("visits/aggregate", { by: "environment" }),
    query("visits/aggregate", { by: "requestPath", limit: "100" }),
    site === "kirke" ? query("events/aggregate", { by: "eventName", filter: sermonFilter }) : undefined,
    showTrend ? query("visits/aggregate", byDay) : undefined,
    showTrend ? query("visits/aggregate", byDay, historyStart, start) : undefined,
    showTrend && site === "kirke"
      ? query("events/aggregate", { ...byDay, filter: sermonFilter }, historyStart, start)
      : undefined,
  ]);

  const visitors = groupCount(visits, "environment", "production", "visitors");
  const visitorHistory = dailyCounts(visitHistory, "visitors");
  const visitorDays = dailyCounts(daily, "visitors");
  let hasMeasuredDay = visitorHistory !== undefined && [...visitorHistory].some(
    ([day, value]) => day >= historyStart && day < start && value > 0,
  );
  const dailyVisitors = visitorDays && (visitorDays.size > 0 || !visitors)
    ? Array.from({ length: days }, (_, index) => {
      const day = start + index * dayMs;
      const value = visitorDays.get(day);
      if (value !== undefined) hasMeasuredDay = true;
      return { day, visitors: value ?? (hasMeasuredDay ? 0 : undefined) };
    })
    : undefined;

  return {
    start,
    lastDay,
    visitors,
    pageviews: groupCount(visits, "environment", "production", "pageviews"),
    // Vercel resets the visitor identifier daily, so historical visitor counts can be summed.
    previousVisitors: previousCount(visitorHistory, previousStart, start),
    dailyVisitors,
    pages: Array.isArray(pages) ? pages.flatMap((row: unknown) => {
      if (!isData(row)) return [];
      const path = row.requestPath;
      const views = count(row.pageviews);
      if (typeof path !== "string" || !/^\/(?!\/)[^?#\\\s]*$/.test(path) || !views)
        return [];
      if (/^\/(admin|api|login|auth)(\/|$)/.test(path)) return [];
      return [{ path, views }];
    }).sort((a, b) => b.views - a.views || a.path.localeCompare(b.path, "nb")).slice(0, 5) : undefined,
    sermonPlays: groupCount(events, "eventName", sermonPlaybackEvent, "count"),
    previousSermonPlays: previousCount(dailyCounts(eventHistory, "count"), previousStart, start),
  };
}
