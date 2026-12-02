import { analyticsEnabled, sermonPlaybackEvent } from "../site-analytics";
import type { Site } from "../types";

export const analyticsDays = 30;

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

export async function getSiteAnalytics(site: Site, now = Date.now()) {
  const token = process.env.BK_ANALYTICS_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  if (!analyticsEnabled() || !token || !projectId) return null;

  const teamId = process.env.BK_ANALYTICS_TEAM_ID;
  const params = {
    ...(teamId ? { teamId } : {}),
    projectId,
    since: new Date(now - analyticsDays * 86400_000).toISOString(),
    until: new Date(now).toISOString(),
  };

  async function query(path: string, extra: Record<string, string>) {
    const url = new URL("/v1/query/web-analytics/" + path, "https://api.vercel.com");
    url.search = new URLSearchParams({ ...params, ...extra }).toString();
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

  // Vercel's count endpoints round timestamp bounds to midnight.
  // Use aggregates for all metrics so they cover the same hours.
  const [visits, pages, events] = await Promise.all([
    query("visits/aggregate", { by: "environment" }),
    query("visits/aggregate", { by: "requestPath", limit: "100" }),
    site === "kirke"
      ? query("events/aggregate", {
        by: "eventName",
        filter: "eventName eq '" + sermonPlaybackEvent + "'",
      })
      : undefined,
  ]);

  return {
    visitors: groupCount(visits, "environment", "production", "visitors"),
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
  };
}
