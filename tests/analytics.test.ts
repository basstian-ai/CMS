import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { getAnalyticsPeriod, getSiteAnalytics } from "../lib/cms/analytics";

function configure(t: TestContext, environment: string) {
  const settings = {
    VERCEL_ENV: environment,
    VERCEL_PROJECT_ID: "prj_test",
    BK_ANALYTICS_ENABLED: "1",
    BK_ANALYTICS_TOKEN: "test-token",
    BK_ANALYTICS_TEAM_ID: "team_test",
  };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
}

const now = Date.parse("2026-12-02T12:00:00Z");
const defaultPeriod = getAnalyticsPeriod(undefined, now);

function day(timestamp: string, metric: string, value: number) {
  return { timestamp: timestamp + "T00:00:00.000Z", [metric]: value };
}

test("CMS bruker hele UTC-dager, sammenligner 30 dager og rangerer sidene", async t => {
  configure(t, "production");
  const queries: URL[] = [];
  const currentStart = "2026-11-02T00:00:00.000Z";
  const historyStart = "2026-09-26T00:00:00.000Z";
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get("Authorization"), "Bearer test-token");
    assert.equal(options.cache, "no-store");
    queries.push(url);
    const by = url.searchParams.get("by");
    const historical = url.searchParams.get("since") === historyStart;
    const events = url.pathname.endsWith("/events/aggregate");
    if (by === "day") {
      const rows = events ? [
        day("2026-10-02", "count", 4),
        day("2026-10-03", "count", 3),
        day("2026-11-01", "count", 5),
      ] : historical ? [
        day("2026-09-26", "visitors", 7),
        day("2026-10-03", "visitors", 30),
        day("2026-11-01", "visitors", 50),
      ] : [
        day("2026-12-01", "visitors", 52),
        day("2026-11-03", "visitors", 44),
      ];
      return Response.json({ data: rows });
    }
    if (by === "environment")
      return Response.json({ data: [{ environment: "production", pageviews: 147, visitors: 96 }] });
    if (by === "eventName")
      return Response.json({ data: [{ eventName: "sermon_playback", count: 12, visitors: 8 }] });
    return Response.json({ data: [
      { requestPath: "/taler", pageviews: 40 },
      { requestPath: "/", pageviews: 80 },
      { requestPath: "/admin", pageviews: 200 },
      { requestPath: "//other.example.com", pageviews: 300 },
      { requestPath: "Others", pageviews: 400 },
    ] });
  });

  const stats = await getSiteAnalytics("kirke", defaultPeriod);
  assert.ok(stats);
  assert.equal(stats.start, Date.parse(currentStart));
  assert.equal(stats.lastDay, Date.parse("2026-12-01"));
  assert.equal(stats.visitors, 96);
  assert.equal(stats.previousVisitors, 80);
  assert.equal(stats.sermonPlays, 12);
  assert.equal(stats.previousSermonPlays, 8);
  assert.deepEqual(stats.pages, [{ path: "/", views: 80 }, { path: "/taler", views: 40 }]);
  assert.equal(stats.dailyVisitors?.length, 30);
  assert.deepEqual(stats.dailyVisitors?.slice(0, 3), [
    { day: Date.parse("2026-11-02"), visitors: 0 },
    { day: Date.parse("2026-11-03"), visitors: 44 },
    { day: Date.parse("2026-11-04"), visitors: 0 },
  ]);
  assert.deepEqual(stats.dailyVisitors?.at(-1), { day: Date.parse("2026-12-01"), visitors: 52 });
  assert.equal(queries.length, 6);
  assert.equal(queries.filter(url => url.searchParams.get("since") === historyStart).length, 2);
  for (const { origin, pathname, searchParams } of queries) {
    assert.equal(origin, "https://api.vercel.com");
    assert.match(pathname, /\/(?:visits|events)\/aggregate$/);
    assert.equal(searchParams.get("projectId"), "prj_test");
    assert.equal(searchParams.get("teamId"), "team_test");
    const historical = searchParams.get("since") === historyStart;
    assert.equal(searchParams.get("since"), historical ? historyStart : currentStart);
    assert.equal(searchParams.get("until"), historical
      ? "2026-11-01T23:59:59.999Z"
      : "2026-12-01T23:59:59.999Z");
    if (pathname.endsWith("/events/aggregate"))
      assert.equal(searchParams.get("filter"), "eventName eq 'sermon_playback'");
    if (searchParams.get("by") === "day") assert.equal(searchParams.get("limit"), "100");
  }
});

test("Delvis historikk gir ingen trend, men kan bekrefte null på en dag uten besøk", async t => {
  configure(t, "production");
  const fetch = t.mock.method(globalThis, "fetch", async (url: URL) => {
    assert.match(url.pathname, /\/visits\/aggregate$/);
    if (url.searchParams.get("by") === "day") {
      const historical = url.searchParams.get("since") === "2026-09-26T00:00:00.000Z";
      return Response.json({ data: [
        historical ? day("2026-11-01", "visitors", 1) : day("2026-11-03", "visitors", 2),
      ] });
    }
    if (url.searchParams.get("by") === "environment")
      return Response.json({ data: [{ environment: "production", visitors: 2 }] });
    return Response.json({ data: [] });
  });

  const stats = await getSiteAnalytics("skole", defaultPeriod);
  assert.ok(stats);
  assert.equal(stats.visitors, 2);
  assert.equal(stats.previousVisitors, undefined);
  assert.equal(stats.dailyVisitors?.[0].visitors, 0);
  assert.equal(fetch.mock.callCount(), 4);
});

test("Dager før første kjente måling får ingen oppdiktede nullverdier", async t => {
  configure(t, "production");
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    const by = url.searchParams.get("by");
    if (by === "environment")
      return Response.json({ data: [{ environment: "production", visitors: 2 }] });
    if (by === "day" && url.searchParams.get("since") === "2026-11-02T00:00:00.000Z")
      return Response.json({ data: [day("2026-11-03", "visitors", 2)] });
    return Response.json({ data: [] });
  });

  const stats = await getSiteAnalytics("skole", defaultPeriod);
  assert.ok(stats);
  assert.equal(stats.previousVisitors, undefined);
  assert.deepEqual(stats.dailyVisitors?.slice(0, 3).map(({ visitors }) => visitors), [undefined, 2, 0]);
});

test("Når dagsmålingene feiler, vises de andre tallene fremdeles", async t => {
  configure(t, "production");
  const fetch = t.mock.method(globalThis, "fetch", async (url: URL) => {
    return url.searchParams.get("by") === "environment"
      ? Response.json({ data: [] })
      : new Response(null, { status: 503 });
  });

  const stats = await getSiteAnalytics("skole", defaultPeriod);
  assert.ok(stats);
  assert.equal(stats.visitors, 0);
  assert.equal(stats.pages, undefined);
  assert.equal(stats.dailyVisitors, undefined);
  assert.equal(stats.previousVisitors, undefined);
  assert.equal(stats.sermonPlays, undefined);
  assert.equal(fetch.mock.callCount(), 4);
});

test("Forhåndsvisninger henter ingen besøksstatistikk", async t => {
  configure(t, "preview");
  const fetch = t.mock.method(globalThis, "fetch");

  assert.equal(await getSiteAnalytics("kirke"), null);
  assert.equal(fetch.mock.callCount(), 0);
});

test("Dagens tall starter ved midnatt i Oslo og hentes fram til nå", async t => {
  configure(t, "production");
  const fetch = t.mock.method(globalThis, "fetch", async (url: URL) => {
    assert.equal(url.searchParams.get("since"), "2026-06-12T22:00:00.000Z");
    assert.equal(url.searchParams.get("until"), "2026-06-12T22:30:00.000Z");
    switch (url.searchParams.get("by")) {
      case "environment": return Response.json({ data: [{ environment: "production", visitors: 5 }] });
      case "eventName": return Response.json({ data: [{ eventName: "sermon_playback", count: 2 }] });
      case "requestPath": return Response.json({ data: [{ requestPath: "/", pageviews: 7 }] });
      default: throw new Error("Uventet gruppering");
    }
  });

  const period = getAnalyticsPeriod("i-dag", Date.parse("2026-06-12T22:30:00.000Z"));
  assert.equal(period.today, "2026-06-13");
  assert.equal(period.lastDay, Date.parse("2026-06-13"));
  assert.equal(period.partial, true);
  const stats = await getSiteAnalytics("kirke", period);
  assert.ok(stats);
  assert.equal(stats.visitors, 5);
  assert.equal(stats.sermonPlays, 2);
  assert.deepEqual(stats.pages, [{ path: "/", views: 7 }]);
  assert.equal(stats.dailyVisitors, undefined);
  assert.equal(stats.previousVisitors, undefined);
  assert.equal(fetch.mock.callCount(), 3);
});

test("Enkeltdatoer følger norsk sommer- og vintertid", () => {
  const summer = getAnalyticsPeriod("2026-03-29", now);
  assert.equal(summer.start, Date.parse("2026-03-28T23:00:00Z"));
  assert.equal(summer.end, Date.parse("2026-03-29T22:00:00Z"));
  const winter = getAnalyticsPeriod("2026-10-25", now);
  assert.equal(winter.start, Date.parse("2026-10-24T22:00:00Z"));
  assert.equal(winter.end, Date.parse("2026-10-25T23:00:00Z"));
  const yesterday = getAnalyticsPeriod("i-gar", now);
  assert.equal(yesterday.lastDay, Date.parse("2026-12-01"));
  assert.equal(yesterday.partial, false);
});

test("Ugyldige datoer bruker standardperioden, mens ukevalget gir sju hele UTC-dager", async t => {
  for (const value of ["2026-02-30", "2026-12-03", "ukjent", ["i-dag", "i-gar"]]) {
    assert.deepEqual(getAnalyticsPeriod(value, now), defaultPeriod);
  }

  configure(t, "production");
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ data: [] }));
  const week = getAnalyticsPeriod("7-dager", now);
  assert.equal(week.start, Date.parse("2026-11-25"));
  assert.equal(week.end, Date.parse("2026-12-02"));
  const stats = await getSiteAnalytics("skole", week);
  assert.equal(stats?.dailyVisitors?.length, 7);
  assert.equal(stats?.sermonPlays, undefined);
  assert.equal(fetch.mock.callCount(), 4);
});
