import test from "node:test";
import { createHash } from "node:crypto";
import { menuFor } from "../components/public/content";
import { POST as assistantPost } from "../app/api/assistant/route";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  auditTrail,
  changeContent,
  getPublishedItems,
  getRevisions,
} from "../lib/cms/store";
import { nextRevision, validateItem } from "../lib/cms/model";
import { advanceMedia, canApproveMedia, reserveMedia } from "../lib/media";
import { localGrant, verifyTotp } from "../lib/cms/auth";
import { dbOp, key } from "../lib/cms/persistence";
import { runDuePublications } from "../lib/cms/schedule";
const site = "kirke",
  writer = { id: "skribent", role: "writer" } as const,
  publisher = { id: "ansvarlig", role: "publisher" } as const;
test("redaktører på begge nettsteder kan godkjenne egen MP3", () => {
  const editor = { ...publisher, site } as const;
  const audio = { author: editor.id, type: "audio/mpeg" };
  assert.ok(canApproveMedia(editor, audio));
  assert.equal(canApproveMedia({ ...editor, role: "writer" }, audio), false);
  assert.ok(canApproveMedia({ ...editor, site: "skole" }, audio));
});

test("publiseringsansvarlige kan godkjenne egne bilder på begge nettsteder", () => {
  for (const mediaSite of ["kirke", "skole"] as const) {
    const editor = { ...publisher, site: mediaSite };
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      const writerImage = { author: writer.id, type };
      assert.ok(canApproveMedia(editor, { author: editor.id, type }));
      assert.ok(canApproveMedia(editor, writerImage));
      assert.equal(canApproveMedia({ ...writer, site: mediaSite }, writerImage), false);
    }
  }
});

async function withTestDb(fn: () => Promise<void>) {
  const vars = [
    "BK_CMS_LOCAL_DIR",
    "BK_SITE",
    "BK_CMS_USERS",
    "BK_CMS_NEWS_EDITORS",
    "BK_ANALYTICS_ENABLED",
    "BK_ANALYTICS_TOKEN",
    "VERCEL_PROJECT_ID",
    "BK_DATABASE",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "BK_KIRKE_UPSTASH_REDIS_REST_URL",
    "BK_KIRKE_UPSTASH_REDIS_REST_TOKEN",
    "BK_SKOLE_UPSTASH_REDIS_REST_URL",
    "BK_SKOLE_UPSTASH_REDIS_REST_TOKEN",
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
    "VERCEL_ENV",
    "VERCEL",
    "BK_READONLY_PREVIEW",
    "NODE_ENV",
  ];
  const env = Object.fromEntries(vars.map((k) => [k, process.env[k]]));
  const dir = await mkdtemp(path.join(tmpdir(), "bk-cms-test-"));
  for (const k of vars) delete process.env[k];
  process.env.BK_CMS_LOCAL_DIR = dir;
  try {
    await fn();
  } finally {
    for (const k of vars) {
      if (env[k] === undefined) delete process.env[k];
      else process.env[k] = env[k];
    }
    await rm(dir, { recursive: true, force: true });
  }
}
async function rpc(token: string, method: string, params?: object) {
  const response = await assistantPost(new Request("https://www.bykirken.no/api/assistant", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));
  assert.equal(response.status, 200);
  return (await response.json()).result;
}

test("MCP avgrenser besøksstatistikk per nettsted, person og klient", async t =>
  withTestDb(async () => {
    const claude = "c".repeat(45), chatgpt = "g".repeat(45), other = "o".repeat(45);
    const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
    const account = {
      id: publisher.id, name: "Redaktør", password: "test",
      sites: { kirke: "publisher", skole: "publisher" },
    };
    const claudeGrant = {
      client: "claude", tokenHash: tokenHash(claude), oauthClientId: "bk-claude", analyticsSites: ["kirke"],
    };
    const accounts = [
      { ...account, assistants: [
        claudeGrant,
        { client: "chatgpt", tokenHash: tokenHash(chatgpt), analyticsSites: ["skole"], publishNews: true },
      ] },
      { ...account, id: "annen", assistants: [{ client: "claude", tokenHash: tokenHash(other) }] },
    ];
    process.env.BK_CMS_USERS = JSON.stringify(accounts);
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_PROJECT_ID = "prj_test";
    process.env.BK_ANALYTICS_TOKEN = "test-token";
    t.mock.method(Date, "now", () => Date.parse("2026-12-02T12:00:00Z"));
    const fetch = t.mock.method(globalThis, "fetch", async (url: URL) => {
      switch (url.searchParams.get("by")) {
        case "day":
          if (url.searchParams.get("since") === "2026-11-25T00:00:00.000Z")
            return Response.json({ data: [{ timestamp: "2026-11-26T00:00:00Z", visitors: 3 }] });
          return new Response(null, { status: 503 });
        case "environment": return Response.json({ data: [{ environment: "production", visitors: 3, pageviews: 8 }] });
        case "requestPath": return Response.json({ data: [
          { requestPath: "/admin", pageviews: 30 }, { requestPath: "/nyheter", pageviews: 7 },
        ] });
        case "eventName": return Response.json({ data: [{ eventName: "sermon_playback", count: 0 }] });
        default: return new Response(null, { status: 503 });
      }
    });
    const tool = async (token: string) => (await rpc(token, "tools/list")).tools
      .find((item: { name: string }) => item.name === "get_analytics");
    async function stats(token: string, args: object = {}) {
      const result = await rpc(token, "tools/call", { name: "get_analytics", arguments: args });
      return result.isError ? result.content[0].text : JSON.parse(result.content[0].text);
    }

    assert.equal((await localGrant("kirke", publisher.id, "bk-claude"))?.readAnalytics, true);
    assert.equal((await localGrant("skole", publisher.id, "bk-claude"))?.readAnalytics, false);
    const analytics = await tool(claude);
    assert.equal(analytics.annotations.readOnlyHint, true);
    assert.deepEqual(analytics.inputSchema.properties.period.type, ["string", "null"]);
    assert.match(await stats(claude), /^503 /);
    process.env.BK_ANALYTICS_ENABLED = "1";
    for (const token of [other, chatgpt]) {
      assert.equal(await tool(token), undefined);
      assert.match(await stats(token), /^403 /);
    }
    for (const args of [{ site: "skole" }, { period: "2026-02-30" }, { period: "2026-12-03" }, { period: 7 }])
      assert.match(await stats(claude, args), /^422 /);
    assert.equal(fetch.mock.callCount(), 0);

    const church = await stats(claude);
    assert.deepEqual(church, {
      site: "kirke", period: "30-dager", timeZone: "UTC", from: "2026-11-02", through: "2026-12-01",
      partial: false, visitors: 3, pageviews: 8, topPages: [{ path: "/nyheter", views: 7 }],
      sermonPlays: 0, dailyVisitors: null, previousVisitors: null, previousSermonPlays: null,
    });
    assert.equal(fetch.mock.callCount(), 6);
    process.env.BK_SITE = "skole";
    assert.equal(await tool(claude), undefined);
    assert.match(await stats(claude), /^403 /);
    assert.ok(await tool(chatgpt));
    assert.deepEqual(await stats(chatgpt, { period: "2026-11-01" }), {
      site: "skole", period: "2026-11-01", timeZone: "Europe/Oslo", from: "2026-11-01", through: "2026-11-01",
      partial: false, visitors: 3, pageviews: 8, topPages: [{ path: "/nyheter", views: 7 }],
    });
    assert.equal(fetch.mock.callCount(), 8);
    process.env.BK_SITE = "kirke";
    assert.deepEqual(await stats(claude, { period: null }), church);
    process.env.BK_SITE = "skole";
    const week = await stats(chatgpt, { period: "7-dager" });
    assert.deepEqual(week.dailyVisitors.slice(0, 3), [
      { date: "2026-11-25", visitors: null },
      { date: "2026-11-26", visitors: 3 },
      { date: "2026-11-27", visitors: 0 },
    ]);
    assert.ok(!("previousSermonPlays" in week));
    fetch.mock.mockImplementation(async () => new Response(null, { status: 503 }));
    assert.match(await stats(chatgpt), /^503 /);
    claudeGrant.analyticsSites = [];
    process.env.BK_CMS_USERS = JSON.stringify(accounts);
    assert.ok(await tool(chatgpt));
    process.env.BK_SITE = "kirke";
    assert.match(await stats(claude), /^403 /);
  }));

test("MCP begrenser statistikkall på tvers av klienter per person og nettsted i 60 sekunder", async t =>
  withTestDb(async () => {
    const claude = "c".repeat(45), chatgpt = "g".repeat(45), other = "o".repeat(45);
    const grant = (client: string, token: string) => ({
      client, tokenHash: createHash("sha256").update(token).digest("hex"), analyticsSites: ["kirke", "skole"],
    });
    const account = { password: "test", sites: { kirke: "publisher", skole: "publisher" } };
    process.env.BK_CMS_USERS = JSON.stringify([
      { ...account, id: "en", assistants: [grant("claude", claude), grant("chatgpt", chatgpt)] },
      { ...account, id: "to", assistants: [grant("claude", other)] },
    ]);
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_PROJECT_ID = "prj_test";
    process.env.BK_ANALYTICS_ENABLED = "1";
    process.env.BK_ANALYTICS_TOKEN = "test-token";
    let now = Date.parse("2026-12-02T12:00:00Z");
    t.mock.method(Date, "now", () => now);
    const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ data: [] }));
    const read = (token: string, period = "i-dag") =>
      rpc(token, "tools/call", { name: "get_analytics", arguments: { period } });
    assert.match((await read(claude, "ugyldig")).content[0].text, /^422 /);
    for (let i = 0; i < 10; i++) assert.ok(!(await read(claude)).isError);
    now += 59_999;
    assert.match((await read(chatgpt, "7-dager")).content[0].text, /^429 /);
    assert.equal(fetch.mock.callCount(), 30);
    assert.ok(!(await read(other)).isError);
    process.env.BK_SITE = "skole";
    assert.ok(!(await read(chatgpt)).isError);
    process.env.BK_SITE = "kirke";
    now++;
    assert.ok(!(await read(chatgpt)).isError);
  }));

test("MCP publiserer nye nyheter med personlig tilgang og journal", async () =>
  withTestDb(async () => {
    const codexToken = "c".repeat(45);
    const chatgptToken = "g".repeat(45);
    const writerToken = "w".repeat(45);
    const secretHash = (secret: string) => createHash("sha256").update(secret).digest("hex");
    process.env.BK_CMS_USERS = JSON.stringify([
      {
        id: publisher.id, name: "Redaktør", password: "test",
        sites: { kirke: "publisher", skole: "publisher" },
        assistants: [
          { client: "codex", tokenHash: secretHash(codexToken), publishNews: true },
          { client: "chatgpt", tokenHash: secretHash(chatgptToken) },
        ],
      },
      {
        id: writer.id, name: "Skribent", password: "test", sites: { kirke: "writer" },
        assistants: [{ client: "codex", tokenHash: secretHash(writerToken), publishNews: true }],
      },
    ]);
    const list = async (token: string) => (await rpc(token, "tools/list")).tools
      .map((tool: { name: string }) => tool.name);
    async function invoke(token: string, name: string, args: object) {
      const result = await rpc(token, "tools/call", { name, arguments: args });
      return result.isError ? result.content[0].text : JSON.parse(result.content[0].text);
    }
    const report = await invoke(writerToken, "check_format", {
      body: "## PaCE Teams\n### Media-teamet\n### Lovsangsteamet\n<table>",
      pageLayout: "sections",
    });
    assert.deepEqual(report.sections, [{ title: "PaCE Teams", subheadings: ["Media-teamet", "Lovsangsteamet"] }]);
    assert.equal(report.layout, "sections");
    assert.equal(report.warnings[0].line, 4);
    assert.deepEqual(await auditTrail(site), []);
    const news = {
      title: "Test av direkte publisering",
      path: "/nyheter/test-direkte-mcp",
      summary: "Ingress",
      body: "Tekst",
      image: "/artikler/842.webp",
    };
    const direct = { requestId: "ny-mcp-nyhet", reason: "Publiser nyheten", item: news };
    assert.ok((await list(codexToken)).includes("publish_news"));
    for (const token of [chatgptToken, writerToken]) {
      assert.ok(!(await list(token)).includes("publish_news"));
      assert.match(await invoke(token, "publish_news", direct), /^403 /);
    }
    process.env.BK_SITE = "skole";
    assert.ok(!(await list(codexToken)).includes("publish_news"));
    assert.match(await invoke(codexToken, "publish_news", direct), /^403 /);
    const accounts = JSON.parse(process.env.BK_CMS_USERS);
    accounts[0].assistants[0].publishSites = ["kirke", "skole"];
    process.env.BK_CMS_USERS = JSON.stringify(accounts);
    assert.ok((await list(codexToken)).includes("publish_news"));
    const schoolNews = await invoke(codexToken, "publish_news", direct);
    assert.equal(schoolNews.url, "https://www.bykirkenkulturskole.no" + news.path);
    assert.equal((await getRevisions(site, schoolNews.id)).length, 0);
    process.env.BK_SITE = site;

    const published = await invoke(codexToken, "publish_news", direct);
    assert.deepEqual(published, {
      id: published.id, revision: 1, state: "published",
      url: "https://www.bykirken.no" + news.path,
    });
    assert.deepEqual(await invoke(codexToken, "publish_news", direct), published);
    const items = await getPublishedItems(site);
    assert.equal(items.find((i) => i.id === published.id)?.image, news.image);
    assert.deepEqual((await auditTrail(site)).map(({ actor, source, action }) =>
      [actor, source, action]), [[publisher.id, "codex", "publish"]]);
    assert.match(await invoke(codexToken, "publish_news", {
      ...direct,
      requestId: "kolliderende-mcp-nyhet",
    }), /^409 /);
    assert.match(await invoke(codexToken, "publish_news", {
      ...direct,
      requestId: "ugyldig-nyhetsadresse",
      item: { ...news, path: "/test-side" },
    }), /^403 /);

    const propose = (token: string, path: string) => invoke(token, "propose_change", {
      baseRevision: 0, requestId: path.split("/").at(-1),
      reason: "Kladd", item: { ...news, kind: "post", path },
    });
    const own = await propose(codexToken, "/nyheter/test-eget-mcp-forslag");
    const other = await propose(chatgptToken, "/nyheter/test-annet-mcp-forslag");
    assert.equal(own.state, "review");
    assert.equal(other.state, "review");
    const fromProposal = (id: string, baseRevision: number, requestId: string) =>
      invoke(codexToken, "publish_news", { id, baseRevision, requestId, reason: "Publiser forslaget" });
    assert.match(await fromProposal(other.id, 1, "publiser-annet-forslag"), /^403 /);
    assert.match(await fromProposal(published.id, 1, "publiser-publisert"), /^403 /);
    assert.match(await fromProposal(own.id, 2, "publiser-feil-revisjon"), /^409 /);
    const approved = await fromProposal(own.id, 1, "publiser-eget-forslag");
    assert.equal(approved.revision, 2);
    assert.equal(approved.state, "published");
    assert.deepEqual(await fromProposal(own.id, 1, "publiser-eget-forslag"), approved);
    assert.equal((await getRevisions(site, other.id))[0].stage, "review");
  }));
test("MCP retter publiserte nyheter per nettsted, person og klient", async () =>
  withTestDb(async () => {
    const token = "c".repeat(45), other = "g".repeat(45), colleague = "p".repeat(45);
    const binding = (client: string, secret: string) => ({
      client, oauthClientId: "bk-" + client, tokenHash: createHash("sha256").update(secret).digest("hex"),
      publishNews: true, publishSites: ["kirke", "skole"],
    });
    const account = { id: publisher.id, name: "Redaktør", password: "test",
      sites: { kirke: "publisher", skole: "publisher" } };
    process.env.BK_CMS_USERS = JSON.stringify([
      { ...account, assistants: [binding("chatgpt", token), binding("codex", other)] },
      { ...account, id: "kollega", assistants: [binding("chatgpt", colleague)] },
    ]);
    const call = async (name: string, args: object, key = token) => {
      const r = await rpc(key, "tools/call", { name, arguments: args });
      return r.isError ? r.content[0].text : JSON.parse(r.content[0].text);
    };
    const enabled = async () => (await rpc(token, "tools/list")).tools
      .some((tool: { name: string }) => tool.name === "update_news");
    const item = { title: "Stilling", path: "/nyheter/stilling", summary: "Søk nå",
      body: "Feil adresse", date: "2026-12-08", image: "/artikler/842.webp" };
    const body = "[pastor@bykirken.no](mailto:pastor@bykirken.no)";
    for (const currentSite of ["kirke", "skole"] as const) {
      process.env.BK_SITE = currentSite;
      const { id } = await call("publish_news", { item, requestId: "stilling", reason: "Publiser" }, other);
      const patch = { id, baseRevision: 1, item: { body }, requestId: "rett-epost", reason: "Rett adresse" };
      assert.equal(await enabled(), false);
      assert.match(await call("update_news", patch), /^403 /);
      const grant = (client: string) => localGrant(currentSite, publisher.id, "bk-" + client);
      const previous = await grant("chatgpt"), unchanged = await grant("codex");
      process.env.BK_CMS_NEWS_EDITORS = currentSite + ":ansvarlig:chatgpt";
      assert.equal(await enabled(), true);
      assert.notEqual((await grant("chatgpt"))?.version, previous?.version);
      assert.deepEqual(await grant("codex"), unchanged);
      for (const key of [other, colleague]) assert.match(await call("update_news", patch, key), /^403 /);
      const before = await call("get_content", { id });
      assert.equal(before.baseRevision, 1);
      assert.deepEqual(before.newsEditor, {
        site: currentSite, account: publisher.id, client: "chatgpt", enabled: true,
      });
      for (const invalid of [{}, { path: "/nyheter/annen" }, { body: null }, { kind: "page" }])
        assert.match(await call("update_news", { ...patch, item: invalid }), /^422 /);
      const result = await call("update_news", patch);
      assert.equal(result.revision, 2);
      assert.deepEqual(await call("update_news", patch), result);
      assert.deepEqual((await call("get_content", { id })).item, { ...before.item, body });
      assert.match(await call("update_news", { ...patch, requestId: "gammel" }), /^409 /);
      await changeContent(currentSite, publisher, { id, action: "save", expected: 2,
        value: { ...item, kind: "post" }, requestId: "kladd" });
      assert.match(await call("update_news", { ...patch, baseRevision: 3, requestId: "vent" }), /^409 /);
      assert.equal((await getRevisions(currentSite, id))[0].stage, "draft");
      assert.equal((await getPublishedItems(currentSite)).find(i => i.id === id)?.body, body);
      await changeContent(currentSite, publisher, { id, action: "discard", expected: 3, requestId: "forkast" });
      await changeContent(currentSite, publisher, { id, action: "withdraw", expected: 4, requestId: "trekk" });
      assert.match(await call("update_news", { ...patch, baseRevision: 5, requestId: "trukket" }), /^409 /);
      const pageId = "test-side";
      await changeContent(currentSite, publisher, { id: pageId, action: "publish", expected: 0,
        value: { ...item, kind: "page", path: "/test-side" }, requestId: "lag-side" });
      assert.match(await call("update_news", { ...patch, id: pageId, requestId: "endre-side" }), /^403 /);
    }
  }));

test("MCP publiserer sider og redigerer toppmenyen og hamburgermenyen uavhengig", async () =>
  withTestDb(async () => {
    const chatgpt = "g".repeat(45);
    const codex = "c".repeat(45);
    const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
    process.env.BK_CMS_USERS = JSON.stringify([{
      id: publisher.id, name: "Redaktør", password: "test",
      sites: { kirke: "publisher", skole: "publisher" },
      assistants: [
        { client: "chatgpt", tokenHash: tokenHash(chatgpt), publishPages: true, publishMenu: true, withdrawContent: true },
        { client: "codex", tokenHash: tokenHash(codex), publishNews: true },
      ],
    }]);
    async function call(name: string, args: object = {}, token = chatgpt) {
      const result = await rpc(token, "tools/call", { name, arguments: args });
      return result.isError ? result.content[0].text : JSON.parse(result.content[0].text);
    }
    const toolNames = async (token: string) => (await rpc(token, "tools/list")).tools
      .map((tool: {name: string}) => tool.name);
    assert.ok((await toolNames(chatgpt)).includes("publish_page"));
    assert.ok((await toolNames(chatgpt)).includes("publish_menu"));
    assert.ok((await toolNames(chatgpt)).includes("remove_menu_item"));
    assert.ok((await toolNames(chatgpt)).includes("unpublish_content"));
    assert.ok(!(await toolNames(codex)).includes("publish_menu"));
    assert.ok(!(await toolNames(codex)).includes("unpublish_content"));
    assert.match(await call("remove_menu_item", {}, codex), /^403 /);
    assert.match(await call("unpublish_content", {}, codex), /^403 /);
    assert.match(await call("get_menu", {}, codex), /^403 /);
    assert.match(await call("publish_page", {}, codex), /^403 /);
    process.env.BK_SITE = "skole";
    assert.ok(!(await toolNames(chatgpt)).includes("publish_page"));
    assert.match(await call("publish_menu"), /^403 /);
    assert.match(await call("unpublish_content"), /^403 /);
    const accounts = JSON.parse(process.env.BK_CMS_USERS);
    accounts[0].assistants[0].publishSites = ["kirke", "skole"];
    process.env.BK_CMS_USERS = JSON.stringify(accounts);
    const schoolPage = await call("publish_page", {
      requestId: "ny-skoleside", reason: "Publiser side", item: { title: "Skoleside", path: "/skoleside", body: "Tekst" },
    });
    assert.equal(schoolPage.url, "https://www.bykirkenkulturskole.no/skoleside");
    const schoolMenu = await call("get_menu");
    const menuUpdate = await call("publish_menu", { id: schoolMenu.id, baseRevision: schoolMenu.baseRevision,
      requestId: "endre-skolemeny", reason: "Oppdater meny", links: [{ label: "Skoleside", url: "/skoleside" }] });
    assert.equal(menuUpdate.url, "https://www.bykirkenkulturskole.no/");
    assert.equal((await call("unpublish_content", { id: schoolPage.id, baseRevision: schoolPage.revision,
      requestId: "avpubliser-skoleside", reason: "Trekk tilbake" })).state, "withdrawn");
    process.env.BK_SITE = site;

    const found = await call("search_content", { query: "/om-oss" });
    const about = await call("get_content", { id: found.find((i: { path: string }) => i.path === "/om-oss").id });
    const edit = { id: about.item.id, baseRevision: about.baseRevision,
      requestId: "rediger-om-oss", reason: "Oppdater ingress", item: { summary: "Ny ingress" } };
    const updated = await call("publish_page", edit);
    assert.equal(updated.state, "published");
    assert.deepEqual(await call("publish_page", edit), updated);
    const aboutAfter = (await call("get_content", { id: about.item.id })).item;
    assert.equal(aboutAfter.summary, "Ny ingress");
    assert.equal(aboutAfter.body, about.item.body);
    assert.deepEqual(aboutAfter.people, about.item.people);
    assert.match(await call("publish_page", { ...edit, requestId: "gammel-om-oss" }), /^409 /);
    assert.match(await call("publish_page", { ...edit, baseRevision: updated.revision,
      requestId: "flytt-om-oss", item: { path: "/flyttet-om-oss" } }), /^422 /);

    const page = { title: "En ny side", path: "/test-mcp-side", summary: "Ingress", body: "Tekst" };
    const created = await call("publish_page", {
      requestId: "ny-side-mcp", reason: "Publiser ny side", item: page,
    });
    assert.equal(created.url, "https://www.bykirken.no/test-mcp-side");
    const draft = await call("propose_change", {
      baseRevision: 0, requestId: "side-utkast", reason: "Opprett forslag",
      item: { ...page, path: "/test-mcp-forslag", kind: "page" },
    });
    const review = { id: draft.id, baseRevision: draft.revision,
      requestId: "publiser-side-forslag", reason: "Publiser egen side med bilde",
      item: { image: "/artikler/842.webp" } };
    assert.equal((await call("publish_page", review)).revision, 2);
    assert.equal((await call("get_content", { id: draft.id })).item.image, "/artikler/842.webp");

    await changeContent(site, writer, {
      id: created.id, expected: created.revision, action: "save", requestId: "redaksjonell-kladd",
      value: { ...page, kind: "page", body: "Redaktørens private kladd" },
    });
    assert.match(await call("get_content", { id: created.id }), /^409 /);
    assert.match(await call("publish_page", {
      id: created.id, baseRevision: 2, requestId: "beskyttet-side", reason: "Oppdater", item: { summary: "Endring" },
    }), /^409 /);

    const menu = await call("get_menu");
    const newLink = { url: created.url.replace("https://www.bykirken.no", ""), label: "En ny side" };
    const changeMenu = { id: menu.id, baseRevision: menu.baseRevision, requestId: "endre-meny",
      reason: "Legg til sist i hamburgermenyen", flyoutLinks: [...menu.flyoutLinks, newLink] };
    const publishedMenu = await call("publish_menu", changeMenu);
    assert.equal(publishedMenu.url, "https://www.bykirken.no/");
    assert.deepEqual(await call("publish_menu", changeMenu), publishedMenu);
    const refreshed = await call("get_menu");
    assert.deepEqual(refreshed.links, menu.links);
    assert.deepEqual(refreshed.flyoutLinks.at(-1), newLink);
    const menuItem = (await getPublishedItems(site)).find((i) => i.id === menu.id);
    assert.deepEqual(menuFor(site, menuItem).flyoutLinks.at(-1), [newLink.url, newLink.label, newLink.label]);
    assert.match(await call("publish_page", { id: menu.id, baseRevision: refreshed.baseRevision,
      requestId: "meny-via-side", reason: "Endre meny via sideskriving", item: { links: [newLink] } }), /^403 /);
    assert.match(await call("publish_menu", { ...changeMenu, requestId: "gammel-meny" }), /^409 /);

    const reordered = [...refreshed.links].reverse();
    const top = await call("publish_menu", { id: menu.id, baseRevision: refreshed.baseRevision,
      requestId: "snu-toppmenyen", reason: "Endre rekkefølge i toppmenyen", links: reordered });
    assert.equal(top.state, "published");
    const finalMenu = await call("get_menu");
    assert.deepEqual(finalMenu.links, reordered);
    assert.deepEqual(finalMenu.flyoutLinks, refreshed.flyoutLinks);
    await changeContent(site, publisher, {
      id: menu.id, expected: finalMenu.baseRevision, requestId: "fjern-spesialmenyen", action: "withdraw",
    });
    const defaults = await call("get_menu");
    assert.equal(defaults.hasPendingChanges, false);
    assert.deepEqual(defaults.links, menu.links);
    assert.deepEqual(defaults.flyoutLinks, menu.flyoutLinks);
    assert.equal((await call("publish_menu", { ...changeMenu, baseRevision: defaults.baseRevision,
      requestId: "ny-hamburgermeny" })).state, "published");
    assert.deepEqual((await call("get_menu")).links, menu.links);
    const beforeRemove = await call("get_menu");
    const removeTest = {
      id: beforeRemove.id, baseRevision: beforeRemove.baseRevision, requestId: "fjern-test-fra-meny",
      reason: "Fjern fra menyen", menu: "flyout", url: newLink.url,
    };
    const removed = await call("remove_menu_item", removeTest);
    assert.equal(removed.state, "published");
    assert.deepEqual(await call("remove_menu_item", removeTest), removed);
    assert.match(await call("remove_menu_item", { ...removeTest, requestId: "utdatert-fjern-test" }), /^409 /);
    const afterRemove = await call("get_menu");
    assert.deepEqual(afterRemove.links, beforeRemove.links);
    assert.deepEqual(afterRemove.flyoutLinks, beforeRemove.flyoutLinks.slice(0, -1));
    assert.equal((await getPublishedItems(site)).find((i) => i.id === created.id)?.title, page.title);

    await call("publish_menu", {
      id: menu.id, baseRevision: afterRemove.baseRevision, requestId: "ett-menypunkt",
      reason: "Gjør klar toppmenyen", links: afterRemove.links.slice(0, 1),
    });
    const oneLink = await call("get_menu");
    const emptyMain = await call("remove_menu_item", {
      id: menu.id, baseRevision: oneLink.baseRevision, requestId: "fjern-siste-toppmenypunkt",
      reason: "Fjern siste menypunkt", menu: "main", url: oneLink.links[0].url,
    });
    assert.equal(emptyMain.state, "published");
    const menuAfterEmpty = await call("get_menu");
    assert.deepEqual(menuAfterEmpty.links, []);
    assert.deepEqual(menuAfterEmpty.flyoutLinks, oneLink.flyoutLinks);

    const withdraw = (id: string, baseRevision: number, requestId: string) =>
      call("unpublish_content", { id, baseRevision, requestId, reason: "Avpubliser" });
    assert.match(await withdraw(created.id, 2, "avpubliser-med-kladd"), /^409 /);
    assert.match(await withdraw(menu.id, menuAfterEmpty.baseRevision, "avpubliser-meny"), /^403 /);
    const withdrawn = await withdraw(draft.id, 2, "avpubliser-side");
    assert.equal(withdrawn.state, "withdrawn");
    assert.deepEqual(await withdraw(draft.id, 2, "avpubliser-side"), withdrawn);
    assert.ok(!(await getPublishedItems(site)).some((i) => i.id === draft.id));
    assert.equal((await getRevisions(site, draft.id))[0].stage, "withdrawn");

    const news = await call("publish_news", {
      requestId: "nyhet-for-avpublisering", reason: "Publiser nyhet",
      item: { ...page, path: "/nyheter/test-avpublisering" },
    }, codex);
    assert.ok((await call("search_content", { query: "/nyheter/test-avpublisering" }))
      .some((i: { id: string }) => i.id === news.id));
    const newsRevision = (await call("get_content", { id: news.id })).baseRevision;
    assert.equal((await withdraw(news.id, newsRevision, "avpubliser-nyhet")).state, "withdrawn");
    assert.ok(!(await getPublishedItems(site)).some((i) => i.id === news.id));
    const audit = await auditTrail(site);
    assert.ok(audit.some((entry) => entry.action === "publish" && entry.source === "chatgpt" && entry.id === menu.id));
    assert.ok(audit.some((entry) => entry.action === "withdraw" && entry.source === "chatgpt" && entry.id === news.id));
  }));
test("samtidig lagring, personlig godkjenning, tilbakestilling og avpublisering", async () =>
  withTestDb(async () => {
    const item = {
      id: "test-post",
      site,
      kind: "post",
      path: "/test-nyhet",
      title: "Test",
      summary: "Ingress",
      body: "Tekst",
    } as const;
    const first = {
      action: "save",
      id: item.id,
      expected: 0,
      requestId: "lagre",
      value: item,
    } as const;
    assert.equal(await changeContent(site, writer, first), 1);
    assert.equal(await changeContent(site, writer, first), 1);
    await assert.rejects(
      changeContent(site, writer, {
        ...first,
        value: { ...item, title: "Uventet" },
      }),
      /Forespørsels-ID/,
    );
    assert.equal(
      (await getPublishedItems(site)).some((i) => i.id === item.id),
      false,
    );
    const attempts = await Promise.allSettled(
      ["a", "b"].map((ticket) =>
        changeContent(site, writer, {
          ...first,
          expected: 1,
          requestId: ticket,
          value: { ...item, title: ticket },
        }),
      ),
    );
    assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
    await changeContent(site, writer, {
      action: "submit",
      id: item.id,
      expected: 2,
      requestId: "send",
    });
    await assert.rejects(
      changeContent(
        site,
        writer,
        { action: "publish", id: item.id, expected: 3, requestId: "self" },
      ),
      /Publiseringsrettighet/,
    );
    assert.equal(
      await changeContent(site, publisher, {
        action: "publish",
        id: item.id,
        expected: 3,
        requestId: "pub",
      }),
      4,
    );
    const live = (await getPublishedItems(site)).find((i) => i.id === item.id);
    assert.ok(live);
    await changeContent(site, writer, {
      action: "restore",
      id: item.id,
      expected: 4,
      target: 1,
      requestId: "restore",
    });
    assert.equal(
      (await getPublishedItems(site)).find((i) => i.id === item.id)?.title,
      live.title,
    );
    await changeContent(site, publisher, {
      action: "discard",
      id: item.id,
      expected: 5,
      requestId: "forkast-etter-publisering",
    });
    assert.deepEqual((await getPublishedItems(site)).find((i) => i.id === item.id), live);
    assert.equal((await getRevisions(site, item.id))[0].publishedVersion, 4);
    await changeContent(site, publisher, {
      action: "withdraw",
      id: item.id,
      expected: 6,
      requestId: "withdraw",
    });
    assert.equal(
      (await getPublishedItems(site)).some((i) => i.id === item.id),
      false,
    );
    assert.equal((await getRevisions(site, item.id)).length, 7);
    assert.equal((await getRevisions("skole", item.id)).length, 0);
  }));
test("forkasting fjerner kladden fra aktiv behandling og bevarer publisert Om oss", async () =>
  withTestDb(async () => {
    const original = (await getPublishedItems(site)).find((item) => item.path === "/om-oss")!;
    const save = {
      action: "save",
      id: original.id,
      expected: 0,
      requestId: "om-oss-kladd",
      value: { ...original, title: "Forslag til ny tittel" },
    } as const;
    const discard = { action: "discard", id: original.id, expected: 1, requestId: "forkast" } as const;
    await changeContent(site, writer, save);
    await assert.rejects(
      changeContent(site, { id: "annen", role: "writer" }, discard),
      /publiseringsansvarlig/,
    );
    assert.equal(await changeContent(site, writer, discard), 2);
    assert.equal(await changeContent(site, writer, discard), 2);
    const [head, draft] = await getRevisions(site, original.id);
    assert.equal(head.stage, "discarded");
    assert.equal(head.publishedVersion, 0);
    assert.deepEqual(head.item, original);
    assert.equal(draft.item.title, save.value.title);
    assert.deepEqual((await getPublishedItems(site)).find((item) => item.id === original.id), original);
    await assert.rejects(
      changeContent(site, publisher, { ...discard, expected: 2, requestId: "forkast-pa-nytt" }),
      /lagret kladd/,
    );

    const id = "upublisert-test";
    await changeContent(site, writer, {
      ...save,
      id,
      requestId: "ny-kladd",
      value: { ...save.value, path: "/upublisert-test" },
    });
    await changeContent(site, publisher, { ...discard, id, requestId: "forkast-upublisert" });
    const [unpublished] = await getRevisions(site, id);
    assert.equal(unpublished.stage, "discarded");
    assert.equal(unpublished.publishedVersion, null);
    assert.equal((await getPublishedItems(site)).some((item) => item.id === id), false);
  }));

test("personlig AI-forslag havner i kø og kan ikke godkjenne", async () =>
  withTestDb(async () => {
    const item = {
      id: "ai-forslag",
      site,
      kind: "page",
      path: "/forslag",
      title: "Test",
      summary: "",
      body: "Tekst",
    } as const;
    const ai = { ...writer, client: "codex" };
    await changeContent(site, ai, {
      action: "save",
      id: item.id,
      expected: 0,
      requestId: "forslag",
      value: item,
    });
    assert.equal((await getRevisions(site, item.id))[0].stage, "review");
    await assert.rejects(
      changeContent(
        site,
        { ...publisher, client: "codex" },
        { action: "publish", id: item.id, expected: 1, requestId: "bad" },
      ),
      /bare foreslå/,
    );
    const proposer = { ...publisher, id: ai.id };
    await changeContent(site, proposer, {
      action: "save", id: item.id, expected: 1, requestId: "rediger-ai", value: { ...item, title: "Endret" },
    });
    await changeContent(site, proposer, {
      action: "submit", id: item.id, expected: 2, requestId: "send-ai",
    });
    assert.equal(await changeContent(site, proposer, {
      action: "publish", id: item.id, expected: 3, requestId: "godkjenn-ai",
    }), 4);
    assert.equal((await getPublishedItems(site)).find(row => row.id === item.id)?.title, "Endret");
  }));
test("publiseringsansvarlig kan publisere eller planlegge egen tale i kirkens CMS", async () =>
  withTestDb(async () => {
    const { reserveMedia, advanceMedia } = await import("../lib/media");
    const path = "kirke/cc751ca6-9012-4cc1-88aa-14fd37d3edd3.mp3";
    const audio = "https://qa.public.blob.vercel-storage.com/approved/" + path;
    const file = { path, author: publisher.id, label: "Lydprøve", size: 1000, type: "audio/mpeg" };
    await reserveMedia(site, file);
    await advanceMedia(site, file, { ...file, url: audio, approvedBy: publisher.id });
    const id = "lokal-tale";
    const item = validateItem(site, id, {
      kind: "sermon", title: "Lokal tale", path: "/taler/lokal-tale", date: "2026-12-01", audio,
    });
    await changeContent(site, publisher, { id, action: "save", expected: 0, requestId: "save", value: item });
    await changeContent(site, publisher, { id, action: "submit", expected: 1, requestId: "submit" });
    const publish = { id, action: "publish", expected: 2, requestId: "publish" } as const;
    await assert.rejects(changeContent(site, writer, publish), /Publiseringsrettighet/);
    const [review] = await getRevisions(site, id);
    const step = { actor: publisher, expected: 2 } as const;
    const scheduled = nextRevision({ ...step, action: "schedule", history: [review],
      scheduledAt: new Date(Date.now() + 60000).toISOString() });
    assert.equal(scheduled.stage, "scheduled");
    assert.equal(nextRevision({ history: [{ ...scheduled, scheduledAt: new Date(0).toISOString() }],
      actor: publisher, expected: 3, action: "publish" }).stage, "published");
    assert.ok(!(await getPublishedItems(site)).some(row => row.id === id));
    await changeContent(site, publisher, publish);
    assert.equal((await getPublishedItems(site)).find(row => row.id === id)?.audio, audio);
  }));

test("taleredaktør kan bare publisere egne, nye taler med egen MP3", async () =>
  withTestDb(async () => {
    const actor = { id: "taleredaktor", role: "sermon-publisher", site } as const;
    const path = "kirke/cc751ca6-9012-4cc1-88aa-14fd37d3edd3.mp3";
    const audio = "https://qa.public.blob.vercel-storage.com/approved/" + path;
    const file = { path, author: actor.id, label: "Lydprøve", size: 1000, type: "audio/mpeg" };
    assert.ok(canApproveMedia(actor, file));
    assert.equal(canApproveMedia(actor, { ...file, author: writer.id }), false);
    assert.equal(canApproveMedia(actor, { ...file, type: "image/png" }), false);
    assert.equal(canApproveMedia({ ...actor, site: "skole" }, file), false);
    await reserveMedia(site, file);
    const approved = { ...file, url: audio, approvedBy: publisher.id, author: writer.id };
    await advanceMedia(site, file, approved);

    const id = "ny-tale";
    const value = validateItem(site, id, {
      kind: "sermon", title: "Ny tale", path: "/taler/ny-tale", date: "2026-12-01", audio,
    });
    const save = { id, action: "save", expected: 0, requestId: "save", value } as const;
    await assert.rejects(changeContent(site, actor, { ...save, value: { ...value, kind: "post" } }), /egne, nye taler/);
    await assert.rejects(changeContent(site, actor, { ...save, value: { ...value, path: "/utenfor-taler" } }), /egne, nye taler/);
    await assert.rejects(changeContent("skole", actor, save), /egne, nye taler/);
    await changeContent(site, actor, save);
    await assert.rejects(changeContent(site, { ...actor, id: "annen-taleredaktor" }, {
      ...save, expected: 1,
    }), /egne, nye taler/);
    await changeContent(site, actor, { id, action: "submit", expected: 1, requestId: "submit" });
    assert.equal((await getPublishedItems(site)).some(item => item.id === id), false);
    const publish = { id, action: "publish", expected: 2, requestId: "publish" } as const;
    await assert.rejects(changeContent(site, actor, { ...publish, action: "schedule" }), /egne, nye taler/);
    await assert.rejects(changeContent(site, actor, publish), /godkjent MP3/);
    await advanceMedia(site, approved, { ...approved, author: actor.id, approvedBy: actor.id });
    assert.equal(await changeContent(site, actor, publish), 3);
    assert.equal((await getPublishedItems(site)).find(item => item.id === id)?.audio, audio);
    await assert.rejects(changeContent(site, actor, { ...publish, action: "withdraw", expected: 3, requestId: "withdraw" }), /Publiserte taler/);
    await assert.rejects(changeContent(site, actor, { ...save, expected: 3, requestId: "edit" }), /Publiserte taler/);
  }));

test("planlegging er bundet til versjon og kan ikke åpne tidligere", () => {
  const item = validateItem(site, "schedule", {
    kind: "post",
    path: "/tid",
    title: "En samling",
    summary: "",
    body: "Beskrivelse",
  });
  const draft = nextRevision({
    history: [],
    actor: writer,
    action: "save",
    expected: 0,
    value: item,
  });
  const review = nextRevision({
    history: [draft],
    actor: writer,
    action: "submit",
    expected: 1,
  });
  assert.throws(
    () => nextRevision({
      history: [review, draft], actor: publisher, action: "schedule", expected: 2,
      scheduledAt: "2099-02-29T10:00:00Z",
    }),
    /tidspunkt frem i tid/,
  );
  const scheduled = nextRevision({
    history: [review, draft],
    actor: publisher,
    action: "schedule",
    expected: 2,
    scheduledAt: new Date(Date.now() + 3600000).toISOString(),
  });
  assert.equal(scheduled.stage, "scheduled");
  assert.equal(scheduled.publishedVersion, null);
  assert.throws(
    () =>
      nextRevision({
        history: [scheduled, review, draft],
        actor: publisher,
        action: "publish",
        expected: 3,
      }),
    /ikke forfalt/,
  );
});

test("innholdsdatoer må finnes i kalenderen også når de har klokkeslett", () => {
  const value = { kind: "post", path: "/dato", title: "Dato" } as const;
  for (const date of [
    "2026-02-29", "2026-02-30T10:00", "2026-02-29T23:15:00+01:00",
    "2026-04-31T10:00:00.000Z",
  ]) {
    assert.throws(() => validateItem(site, "dato", { ...value, date }), /Ugyldig dato/);
    assert.throws(() => validateItem(site, "dato", { ...value, end: date }), /Ugyldig dato/);
  }
  for (const date of [
    "2024-02-29", "2024-02-29T00:15", "2024-02-29T00:15:00+01:00",
    "2024-02-29T10:00:00.123Z",
  ]) {
    assert.equal(validateItem(site, "dato", { ...value, date }).date, date);
  }
});

test("eldre jobber som krever ny vurdering blokkerer ikke publiseringskøen", async (t) =>
  withTestDb(async () => {
    await writeFile(path.join(process.env.BK_CMS_LOCAL_DIR!, "users.json"), JSON.stringify([
      { id: publisher.id, name: "Ansvarlig", password: "test", sites: { [site]: "publisher" } },
    ]));
    const id = "etter-blokkerte-jobber";
    const retiredId = "jobb-med-trukket-bilde";
    const due = Date.now() + 60_000;
    const file = {
      path: "kirke/cc751ca6-9012-4cc1-88aa-14fd37d3edd3.png",
      author: writer.id, label: "Bilde", size: 10, type: "image/png",
    };
    const url = "https://qa.public.blob.vercel-storage.com/approved/" + file.path;
    const approved = { ...file, url, approvedBy: publisher.id };
    await reserveMedia(site, file);
    assert.ok(await advanceMedia(site, file, approved));
    for (const job of [
      { id: retiredId, image: url, date: due - 500 },
      { id, image: undefined, date: due },
    ]) {
      await changeContent(site, writer, {
        id: job.id, action: "save", expected: 0, requestId: `lagre-${job.id}`,
        value: { kind: "post", path: `/nyheter/${job.id}`, title: job.id, image: job.image },
      });
      await changeContent(site, writer, {
        id: job.id, action: "submit", expected: 1, requestId: `send-${job.id}`,
      });
      await changeContent(site, publisher, {
        id: job.id, action: "schedule", expected: 2, requestId: `planlegg-${job.id}`,
        scheduledAt: new Date(job.date).toISOString(),
      });
    }
    assert.ok(await advanceMedia(site, approved, {
      ...approved, phase: "retiring", url: undefined, retiredUrl: url, retiredBy: publisher.id,
    }));
    await dbOp(site, [], true, (db) => {
      for (let i = 0; i < 30; i++) {
        const blocked = `blokkert-${i}`;
        db[`scheduled/${blocked}`] = JSON.stringify({
          id: blocked, expected: 3, actor: "fjernet", date: new Date(due - 1000).toISOString(),
        });
      }
    });
    const clock = t.mock.method(Date, "now", () => due + 1000);
    try {
      assert.deepEqual(await runDuePublications(site), { published: 1, conflicts: 0, requiresReview: 31 });
      assert.equal((await getRevisions(site, id))[0].stage, "published");
      assert.equal((await getRevisions(site, retiredId))[0].stage, "scheduled");
      assert.deepEqual(await runDuePublications(site), { published: 0, conflicts: 0, requiresReview: 31 });
    } finally {
      clock.mock.restore();
    }
  }));

test("TOTP verifiserer RFC 6238-vektoren og skiller miljøer", () => {
  assert.equal(
    verifyTotp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "287082", 59000),
    1,
  );
  assert.equal(
    verifyTotp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "111111", 59000),
    null,
  );
  assert.ok(key("kirke", "heads").includes(":kirke:"));
  assert.notEqual(key("kirke", "heads"), key("skole", "heads"));
});
test("uklare lenker og beskyttede stier avvises", () => {
  const item = {
    kind: "page" as const,
    title: "Tittel",
    body: "",
    summary: "",
  };
  for (const path of [
    "//example.org",
    "/admin/side",
    "/login/moterapport",
    "/%2E%2E/a",
    "/a?b",
    "/",
  ])
    assert.throws(() => validateItem(site, "id", { ...item, path }));
  assert.throws(() =>
    validateItem(site, "id", {
      ...item,
      path: "/test",
      audio: "javascript:test",
    }),
  );
});

test("skrivebeskyttet Git-preview uten Redis og ingen produksjonsfallback", async () =>
  withTestDb(async () => {
    const { readonlyPreview } = await import("../lib/cms/persistence");
    process.env.VERCEL_ENV = "preview";
    assert.equal(readonlyPreview(), true);
    assert.ok((await getPublishedItems("kirke")).length > 0);
    await assert.rejects(
      changeContent(site, writer, {
        action: "submit",
        id: "test",
        expected: 0,
        requestId: "preview",
      }),
      /skrivebeskyttet/,
    );
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL = "1";
    assert.equal(readonlyPreview(), false);
    await assert.rejects(
      getPublishedItems("kirke"),
      /Databasen er ikke konfigurert/,
    );
  }));

test("OAuth binder engangskode og roterende fornyelse til samtykke, klient, ressurs og PKCE", async () =>
  withTestDb(async () => {
    const { createHash, randomBytes } = await import("node:crypto");
    const { exchange, authorization, issueCode, readAccess } =
      await import("../lib/cms/oauth-local");
    const vars = [
      "BK_ASSISTANT_RESOURCE",
      "BK_ASSISTANT_CLIENTS",
      "BK_ASSISTANT_ISSUER",
    ];
    const old = Object.fromEntries(vars.map((k) => [k, process.env[k]]));
    const resource = "https://test.example/api/assistant",
      redirect = "https://app.example/callback",
      secret = randomBytes(32).toString("hex"),
      client_id = "test";
    const verifier = randomBytes(36).toString("base64url"),
      challenge = createHash("sha256").update(verifier).digest("base64url");
    try {
      delete process.env.BK_ASSISTANT_ISSUER;
      process.env.BK_ASSISTANT_RESOURCE = resource;
      process.env.BK_ASSISTANT_CLIENTS = JSON.stringify([
        {
          id: client_id,
          name: "Test",
          redirects: [redirect],
          secretHash: createHash("sha256").update(secret).digest("hex"),
        },
      ]);
      const params = {
        client_id,
        redirect_uri: redirect,
        resource,
        state: "test",
        code_challenge: challenge,
        code_challenge_method: "S256",
        response_type: "code",
      };
      assert.throws(() =>
        authorization(
          new URLSearchParams({
            ...params,
            resource: "https://wrong.example/",
          }),
        ),
      );
      const grant = { id: "test-person", version: "test-v1" };
      const binding = async () => grant;
      const code = await issueCode(
        site,
        grant,
        authorization(new URLSearchParams(params)),
      );
      const token = {
        client_id,
        client_secret: secret,
        grant_type: "authorization_code",
        code_verifier: verifier,
        redirect_uri: redirect,
        resource,
        code,
      };
      await assert.rejects(
        exchange(
          site,
          new URLSearchParams({ ...token, code_verifier: "X".repeat(48) }),
          null,
          binding,
        ),
        /PKCE/,
      );
      const access = await exchange(
        site,
        new URLSearchParams(token),
        null,
        binding,
      );
      assert.equal(
        (await readAccess(site, access.access_token))?.user,
        grant.id,
      );
      assert.equal(await readAccess("skole", access.access_token), null);
      await assert.rejects(
        exchange(site, new URLSearchParams(token), null, binding),
      );
      const refresh = new URLSearchParams({
        client_id,
        client_secret: secret,
        grant_type: "refresh_token",
        refresh_token: access.refresh_token,
        resource,
      });
      await assert.rejects(
        exchange(site, refresh, null, async () => null),
        /tilbakekalt/,
      );
      assert.ok((await exchange(site, refresh, null, binding)).refresh_token);
      await assert.rejects(exchange(site, refresh, null, binding));
      process.env.BK_ASSISTANT_CLIENTS = "[]";
      assert.equal(await readAccess(site, access.access_token), null);
    } finally {
      for (const k of vars) {
        if (old[k] === undefined) delete process.env[k];
        else process.env[k] = old[k];
      }
    }
  }));

test("tilbaketrukket medium sperres atomisk ved publisering og fjernes fra synlige sider", async () =>
  withTestDb(async () => {
    const {
      reserveMedia,
      advanceMedia,
      getMedia,
      finishRetirement,
      hideRetiredMedia,
    } = await import("../lib/media");
    const p = "kirke/cc751ca6-9012-4cc1-88aa-14fd37d3edd3.png",
      url = "https://qa.public.blob.vercel-storage.com/approved/" + p;
    const base = {
      path: p,
      author: "skribent",
      label: "prøve",
      size: 22,
      type: "image/png",
      expectedSize: 22,
      phase: "private" as const,
    };
    await reserveMedia(site, base);
    const approving = {
      ...base,
      phase: "approving" as const,
      operation: "én",
      leaseUntil: Date.now() + 300000,
    };
    assert.equal(await advanceMedia(site, base, approving), true);
    const approved = {
      ...base,
      phase: "approved" as const,
      url,
      approvedBy: "ansvarlig",
    };
    assert.equal(await advanceMedia(site, approving, approved), true);
    const id = "bilde-test",
      value = {
        id,
        site,
        kind: "page",
        path: "/medieproeve",
        title: "Bildetest",
        body: "![Bildet](" + url + ")",
        summary: "",
      } as const;
    await changeContent(site, writer, {
      action: "save",
      id,
      expected: 0,
      requestId: "m1",
      value,
    });
    await changeContent(site, writer, {
      action: "submit",
      id,
      expected: 1,
      requestId: "m2",
    });
    const retired = {
      ...approved,
      url: undefined,
      retiredUrl: url,
      phase: "retiring" as const,
      retiredBy: "ansvarlig",
      retiredAt: new Date().toISOString(),
      retiredReason: "Tillatelse trukket tilbake",
    };
    assert.equal(await advanceMedia(site, approved, retired), true);
    assert.equal(await advanceMedia(site, approving, approved), false);
    await assert.rejects(
      changeContent(site, publisher, {
        action: "publish",
        id,
        expected: 2,
        requestId: "m3",
      }),
      /mistet publiseringsretten/,
    );
    const [filtered] = await hideRetiredMedia(site, [{
      ...value,
      body: value.body + "\n\nSe [bildet](" + url + ").",
      links: [{ url, label: "Fil" }],
      people: [{ group: "Stab", name: "Test", role: "Ansatt", photo: url }],
    }]);
    const [formatted] = await hideRetiredMedia(site, [{
      ...value, body: 'Se [**bildet**](<' + url + '> "Fil") og <' + url + '>.',
    }]);
    assert.ok(!formatted.body.includes(url));
    assert.match(formatted.body, /Se bildet og /);
    assert.deepEqual(filtered.links, []);
    assert.equal(filtered.body.trim(), "Se bildet.");
    assert.equal(filtered.people?.[0].photo, undefined);
    const removed: string[] = [];
    assert.equal(
      await finishRetirement(site, retired, async (path) => {
        removed.push(path);
      }),
      true,
    );
    assert.deepEqual(removed, ["approved/" + p, p]);
    const latest = await getMedia(site, p);
    assert.equal(latest?.phase, "retired");
    assert.equal(
      await finishRetirement(site, latest!, async () => {
        throw new Error("andre sletting");
      }),
      true,
    );
  }));

test("nyheter og sider kan sendes rett fra skjemaet og beholder publisert versjon under redigering", async () =>
  withTestDb(async () => {
    for (const kind of ["post", "page"] as const) {
      const id = "direkte-" + kind;
      const item = { id, site, kind, path: "/" + id, title: "Tittel", summary: "Ingress", body: "Første tekst" } as const;
      const submit = { id, action: "submit", expected: 0, requestId: id + "-send", value: item } as const;
      assert.equal(await changeContent(site, writer, submit), 1);
      assert.equal(await changeContent(site, writer, submit), 1);
      assert.equal((await getRevisions(site, id))[0].stage, "review");
      assert.ok(!(await getPublishedItems(site)).find(i => i.id === id));
      await assert.rejects(changeContent(site, writer, {
        id, action: "publish", expected: 1, requestId: id + "-egen",
      }), /Publiseringsrettighet/);
      await changeContent(site, publisher, { id, action: "publish", expected: 1, requestId: id + "-publiser" });
      const live = (await getPublishedItems(site)).find(i => i.id === id)!;
      if (kind === "post") assert.ok(Number.isFinite(Date.parse(live.date!)));
      else assert.equal(live.date, undefined);
      await changeContent(site, writer, {
        ...submit, expected: 2, requestId: id + "-endre",
        value: {
          ...live,
          body: "Andre tekst",
          ...(kind === "post" ? { date: "2020-01-05" } : { pageLayout: "sections" }),
        },
      });
      assert.equal((await getPublishedItems(site)).find(i => i.id === id)?.body, live.body);
      await changeContent(site, publisher, { id, action: "publish", expected: 3, requestId: id + "-godkjenn" });
      const updated = (await getPublishedItems(site)).find(i => i.id === id)!;
      assert.equal(updated.body, "Andre tekst");
      assert.equal(updated.date, kind === "post" ? "2020-01-05" : undefined);
      assert.equal(updated.pageLayout, kind === "page" ? "sections" : undefined);
    }
  }));

test("publiseringsansvarlig kan publisere egne sider og nyheter direkte på begge nettsteder", async () =>
  withTestDb(async () => {
    for (const site of ["kirke", "skole"] as const) {
      for (const kind of ["page", "post"] as const) {
        const id = `egen-${kind}`;
        const value = { kind, path: `/${id}`, title: `Tittel på ${site}`, body: "Første tekst" };
        const publish = { action: "publish", id, expected: 0, requestId: `${id}-ny`, value } as const;
        await assert.rejects(changeContent(site, writer, publish), /Publiseringsrettighet/);
        assert.equal(await changeContent(site, publisher, publish), 1);
        assert.equal(await changeContent(site, publisher, publish), 1);
        const [first] = await getRevisions(site, id);
        assert.equal(first.stage, "published");
        assert.equal(first.actor, publisher.id);
        assert.equal(first.publishedVersion, 1);
        assert.equal(first.item.title, value.title);
        if (kind === "post") assert.ok(Number.isFinite(Date.parse(first.item.date!)));

        await changeContent(site, publisher, {
          action: "save", id, expected: 1, requestId: `${id}-kladd`, value: { ...value, body: "Lagret kladd" },
        });
        assert.equal((await getPublishedItems(site)).find(item => item.id === id)?.body, value.body);
        const expected = kind === "page" ? 2 : 3;
        if (kind === "post") {
          await changeContent(site, publisher, { action: "submit", id, expected: 2, requestId: `${id}-send` });
        }
        assert.equal(await changeContent(site, publisher, {
          action: "publish", id, expected, requestId: `${id}-publiser-kladd`,
        }), expected + 1);
        const published = (await getPublishedItems(site)).find(item => item.id === id)!;
        assert.equal(published.body, "Lagret kladd");
        assert.equal(published.date, first.item.date);

        const updated = {
          ...value, body: "Siste tekst",
          ...(kind === "post" ? { date: "2025-11-04" } : { pageLayout: "sections" as const }),
        };
        assert.equal(await changeContent(site, publisher, {
          ...publish, value: updated, expected: expected + 1, requestId: `${id}-endre`,
        }), expected + 2);
        const live = (await getPublishedItems(site)).find(item => item.id === id)!;
        assert.equal(live.body, updated.body);
        assert.equal(live.date, kind === "post" ? "2025-11-04" : undefined);
        assert.equal(live.pageLayout, kind === "page" ? "sections" : undefined);
      }
    }
    assert.equal((await getPublishedItems("kirke")).find(item => item.id === "egen-page")?.title, "Tittel på kirke");
  }));

test("redaktøren kan publisere felles kladd og nettstedsinnstillinger", async () =>
  withTestDb(async () => {
    const id = "felles-kladd";
    const value = { kind: "page", path: `/${id}`, title: "Felles side" } as const;
    await changeContent(site, writer, { id, action: "save", expected: 0, requestId: "skribent-kladd", value });
    await changeContent(site, publisher, {
      id, action: "save", expected: 1, requestId: "felles-kladd", value: { ...value, body: "Endret" },
    });
    assert.equal(await changeContent(site, publisher, {
      id, action: "publish", expected: 2, requestId: "publiser-felles",
    }), 3);
    assert.equal(await changeContent(site, publisher, {
      id: "redaksjon-hovedmeny", action: "publish", expected: 0, requestId: "publiser-meny",
      value: { ...value, path: "/hovedmeny" },
    }), 1);
    await assert.rejects(changeContent(site, { id: "taleredaktor", role: "sermon-publisher" }, {
      id: "ny-side", action: "publish", expected: 0, requestId: "publiser-side", value,
    }), /egne, nye taler/);
  }));

test("redaktøren kan publisere en gjenopprettet kladd", async () =>
  withTestDb(async () => {
    const approver = { id: "annen-publiseringsansvarlig", role: "publisher" } as const;
    for (const author of [writer, { ...publisher, client: "codex" }]) {
      const id = `gjenopprett-${author.id}`;
      const value = { kind: "page", path: `/${id}`, title: "Publisert side" } as const;
      await changeContent(site, publisher, { id, action: "publish", expected: 0, requestId: `${id}-ny`, value });
      await changeContent(site, author, {
        id, action: "save", expected: 1, requestId: `${id}-forslag`, value: { ...value, title: "Eldre forslag" },
      });
      const assistant = "client" in author;
      const draftVersion = assistant ? 3 : 2;
      if (assistant) {
        await changeContent(site, approver, { id, action: "return", expected: 2, requestId: `${id}-returner` });
      }
      await changeContent(site, approver, { id, action: "discard", expected: draftVersion, requestId: `${id}-forkast` });
      const version = await changeContent(site, publisher, {
        id, action: "restore", expected: draftVersion + 1, requestId: `${id}-gjenopprett`, target: 2,
      });
      const [restored] = await getRevisions(site, id);
      assert.equal(restored.restored, true);
      assert.equal(await changeContent(site, publisher, {
        id, action: "publish", expected: version, requestId: `${id}-publiser`,
      }), version + 1);
      assert.equal((await getPublishedItems(site)).find(item => item.id === id)?.title, "Eldre forslag");
    }
  }));
