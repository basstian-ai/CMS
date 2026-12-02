import { analyticsEnabled, sermonPlaybackEvent } from "../site-analytics";
import type { Site } from "../types";

export const analyticsDays = 30;
const dayMs = 86_400_000;
const periodMs = analyticsDays * dayMs;
const historyCheckMs = 7 * dayMs;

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

export async function getSiteAnalytics(site: Site, now = Date.now()) {
  const token = process.env.BK_ANALYTICS_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  if (!analyticsEnabled() || !token || !projectId) return null;

  const teamId = process.env.BK_ANALYTICS_TEAM_ID;
  const params = { ...(teamId ? { teamId } : {}), projectId };
  // Vercel's day buckets use UTC. Its upper bound is inclusive.
  const end = Math.floor(now / dayMs) * dayMs;
  const start = end - periodMs;
  const previousStart = start - periodMs;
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
    query("visits/aggregate", byDay),
    query("visits/aggregate", byDay, historyStart, start),
    site === "kirke"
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
    ? Array.from({ length: analyticsDays }, (_, index) => {
      const day = start + index * dayMs;
      const value = visitorDays.get(day);
      if (value !== undefined) hasMeasuredDay = true;
      return { day, visitors: value ?? (hasMeasuredDay ? 0 : undefined) };
    })
    : undefined;

  return {
    start,
    lastDay: end - dayMs,
    visitors,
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
