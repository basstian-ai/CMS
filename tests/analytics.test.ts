import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { getSiteAnalytics } from "../lib/cms/analytics";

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

test("CMS henter de tre målingene for samme periode og rangerer offentlige sider", async t => {
  configure(t, "production");
  const queries: URL[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get("Authorization"), "Bearer test-token");
    queries.push(url);
    if (url.searchParams.get("by") === "environment")
      return Response.json({ data: [{ environment: "production", pageviews: 147, visitors: 96 }] });
    if (url.searchParams.get("by") === "eventName")
      return Response.json({ data: [{ eventName: "sermon_playback", count: 12, visitors: 8 }] });
    return Response.json({ data: [
      { requestPath: "/taler", pageviews: 40 },
      { requestPath: "/", pageviews: 80 },
      { requestPath: "/admin", pageviews: 200 },
      { requestPath: "//other.example.com", pageviews: 300 },
      { requestPath: "Others", pageviews: 400 },
    ] });
  });

  assert.deepEqual(await getSiteAnalytics("kirke", Date.parse("2026-12-02T12:00:00Z")), {
    visitors: 96,
    pages: [{ path: "/", views: 80 }, { path: "/taler", views: 40 }],
    sermonPlays: 12,
  });
  assert.equal(queries.length, 3);
  for (const { origin, pathname, searchParams } of queries) {
    assert.equal(origin, "https://api.vercel.com");
    assert.match(pathname, /\/(?:visits|events)\/aggregate$/);
    assert.equal(searchParams.get("projectId"), "prj_test");
    assert.equal(searchParams.get("teamId"), "team_test");
    assert.equal(searchParams.get("since"), "2026-11-02T12:00:00.000Z");
    assert.equal(searchParams.get("until"), "2026-12-02T12:00:00.000Z");
  }
  assert.equal(queries.find(url => url.pathname.endsWith("/events/aggregate"))
    ?.searchParams.get("filter"), "eventName eq 'sermon_playback'");
});

test("Når en måling feiler, vises de andre tallene fremdeles", async t => {
  configure(t, "production");
  const fetch = t.mock.method(globalThis, "fetch", async (url: URL) => {
    return url.searchParams.get("by") === "environment"
      ? Response.json({ data: [] })
      : new Response(null, { status: 503 });
  });

  assert.deepEqual(await getSiteAnalytics("skole"), {
    visitors: 0, pages: undefined, sermonPlays: undefined,
  });
  assert.equal(fetch.mock.callCount(), 2);
});

test("Forhåndsvisninger henter ingen besøksstatistikk", async t => {
  configure(t, "preview");
  const fetch = t.mock.method(globalThis, "fetch");

  assert.equal(await getSiteAnalytics("kirke"), null);
  assert.equal(fetch.mock.callCount(), 0);
});
