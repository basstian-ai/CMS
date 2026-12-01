import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import {
  suggestedAddress,
  unavailableAddress,
  publishedAddressLocked,
} from "../lib/cms/addresses";
import { validateItem, type Change, type Revision } from "../lib/cms/model";
import {
  changeContent,
  getPublishedItems,
  getRevisions,
} from "../lib/cms/store";
import { getMap } from "../lib/cms/persistence";
import { getSeedItems } from "../lib/seed";
import type { ContentItem } from "../lib/types";

let dir: string;
const savedEnv = new Map<string, string | undefined>();
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "bk-editor-addresses-"));
  const keys = [
    "BK_CMS_LOCAL_DIR",
    "BK_READONLY_PREVIEW",
    "BK_DATABASE",
    "VERCEL_ENV",
    "VERCEL",
    "NODE_ENV",
    ...Object.keys(process.env).filter(
      (k) => k.includes("UPSTASH_REDIS_REST") || k.startsWith("KV_REST_API_"),
    ),
  ];
  for (const key of keys) {
    savedEnv.set(key, process.env[key]);
    delete process.env[key];
  }
  process.env.BK_CMS_LOCAL_DIR = dir;
});
after(async () => {
  for (const [key, previous] of savedEnv) {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
  await rm(dir, { recursive: true, force: true });
});

const writer = { id: "test-writer", role: "writer" } as const;
const publisher = { id: "test-publisher", role: "publisher" } as const;
function page(
  id: string,
  path: string,
  kind: ContentItem["kind"] = "page",
): ContentItem {
  return { id, site: "kirke", kind, path, title: id, summary: "", body: "" };
}
function save(item: ContentItem, expected = 0) {
  return changeContent("kirke", writer, {
    id: item.id,
    action: "save",
    expected,
    requestId: crypto.randomUUID(),
    value: item,
  });
}
function action(id: string, name: Change, expected: number, target?: number) {
  return changeContent("kirke", name === "publish" ? publisher : writer, {
    id,
    action: name,
    expected,
    requestId: crypto.randomUUID(),
    target,
  });
}

test("adresseforslaget unngår faste sider, gamle omdirigeringer og publiserte nettadresser", () => {
  assert.equal(
    suggestedAddress("kirke", "page", "Kontakt", new Set(["/kontakt-2"])),
    "/kontakt-3",
  );
  assert.equal(
    suggestedAddress("kirke", "page", "Forside", new Set()),
    "/forside-2",
  );
  assert.equal(
    suggestedAddress("skole", "post", "Hovedmeny", new Set()),
    "/nyheter/hovedmeny",
  );
  assert.equal(
    suggestedAddress("kirke", "post", "Åpen øvelse", new Set()),
    "/nyheter/apen-ovelse",
  );
  for (const url of [
    "/kontakt",
    "/kontakt/",
    "/Kontakt",
    "/%6bontakt",
    "/admin",
    "/lyd/fil.mp3",
    "/nettstedskart",
    "/om-oss/fellesskap.webp",
    "/kalender/gcal-abc",
    "/taletest",
    "/index.php",
    "/ugyldig%",
  ])
    assert.ok(unavailableAddress("kirke", url), url);
  assert.ok(unavailableAddress("skole", "/soknadskjema"));
  assert.equal(unavailableAddress("kirke", "/om-oss/junior"), false);
});

test("samtidige kladder deler ikke nettadresse, og forkasting og adressebytte frigjør den", async () => {
  const first = page("forste", "/fellesskap-ny");
  const other = page("annen", "/fellesskap-ny/");
  const result = await Promise.allSettled([save(first), save(other)]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  const winner = result[0].status === "fulfilled" ? first : other;
  const later = winner === first ? other : first;
  const updated = { ...winner, path: "/annet-fellesskap" };
  await save(updated, 1);
  await save(later);
  await action(updated.id, "discard", 2);
  await save(page("frigitt", updated.path));
  await assert.rejects(action(updated.id, "restore", 3, 2), /allerede i bruk/);
});

test("bare snarveiene og eldre spesialsider får bruke forside og hovedmeny", async () => {
  await assert.rejects(
    save(page("vanlig-side", "/forside")),
    /annen nettadresse/,
  );
  await assert.rejects(
    save(page("redaksjon-forside", "/forside", "post")),
    /annen nettadresse/,
  );
  await save(page("redaksjon-forside", "/forside"));
  await assert.rejects(
    save(page("prefikstest", "/om-oss/fellesskap.webp")),
    /annen nettadresse/,
  );
});

// Write the earlier on-disk representation, from before drafts reserved addresses.
async function addLegacy(
  item: ContentItem,
  stage: "draft" | "published",
  date: string,
) {
  const file = path.join(dir, "kirke.json");
  const db = JSON.parse(
    await readFile(file, "utf8").catch((e) => {
      if (e.code === "ENOENT") return "{}";
      throw e;
    }),
  );
  const rev: Revision = {
    item,
    stage,
    date,
    number: 1,
    previous: 0,
    actor: writer.id,
    source: "cms",
    reviewers: [writer.id],
    reason: "",
    publishedVersion: stage === "published" ? 1 : null,
  };
  db["heads/" + item.id] = db["history:" + item.id + "/1"] =
    JSON.stringify(rev);
  if (stage === "published") {
    db["published/" + item.id] = JSON.stringify(item);
    db["routes/" + item.path.toLowerCase()] = item.id;
  }
  await writeFile(file, JSON.stringify(db));
}

test("gamle kladder beholder adressen, og eldre spesialsider kan oppdateres", async () => {
  const draft = page("historisk-kladd", "/ufullfort");
  await addLegacy(draft, "draft", "2025-04-01T12:00:00Z");
  await assert.rejects(save(page("forsok", draft.path)), /allerede i bruk/);
  await save({ ...draft, title: "Oppdatert" }, 1);
  const menu = page("gammel-meny", "/hovedmeny/");
  await addLegacy(menu, "published", "2025-04-02T12:00:00Z");
  await save({ ...menu, links: [{ label: "Om oss", url: "/om-oss" }] }, 1);
  assert.equal(
    publishedAddressLocked(
      "kirke",
      undefined,
      await getRevisions("kirke", menu.id),
    ),
    true,
  );
});

test("gamle feilpubliseringer får en fungerende adresse og beholder første publiseringsdato", async () => {
  const wrong = page("gammel-nyhet", "/kontakt", "post");
  const firstDate = "2024-02-14T10:00:00.000Z";
  await addLegacy(wrong, "published", firstDate);
  const findLive = async () =>
    (await getPublishedItems("kirke")).find((i) => i.id === wrong.id)!;
  assert.equal((await findLive()).date, firstDate);
  assert.equal(
    publishedAddressLocked(
      "kirke",
      undefined,
      await getRevisions("kirke", wrong.id),
    ),
    false,
  );
  const revised = { ...wrong, path: "/nyheter/kontaktinfo" };
  await save(revised, 1);
  await action(wrong.id, "submit", 2);
  await action(wrong.id, "publish", 3);
  assert.equal((await findLive()).path, revised.path);
  assert.equal((await getMap("kirke", "routes"))["/kontakt"], undefined);
  assert.equal((await findLive()).date, firstDate);
  assert.equal(
    publishedAddressLocked(
      "kirke",
      undefined,
      await getRevisions("kirke", wrong.id),
    ),
    true,
  );
  await action(wrong.id, "restore", 4, 1);
  assert.equal(
    (await getRevisions("kirke", wrong.id))[0].item.path,
    revised.path,
  );
  await assert.rejects(
    save({ ...revised, path: "/enda-en-flytting" }, 5),
    /Behold publisert nettadresse/,
  );
});

test("dato settes ved publisering av nye saker og eksplisitt tilbakedatering bevares", async () => {
  for (const [id, date] of [
    ["nyheten", undefined],
    ["historien", "2022-06-02"],
  ] as const) {
    const item = { ...page(id, "/nyheter/" + id, "post"), date };
    await save(item);
    await action(id, "submit", 1);
    const since = Date.now();
    await action(id, "publish", 2);
    const [published] = await getRevisions("kirke", id);
    if (date) assert.equal(published.item.date, date);
    else
      assert.ok(
        Date.parse(published.item.date!) >= since &&
          Date.parse(published.item.date!) <= Date.now(),
      );
  }
});

test("arkivets taletekster kan valideres uten å endre dato og opprinnelig lydadresse", () => {
  const sermons = getSeedItems("kirke").filter((i) => i.kind === "sermon");
  assert.ok(sermons.some((item) => item.audio?.includes(" ")));
  for (const seed of sermons) {
    const saved = validateItem(
      "kirke",
      seed.id,
      { ...seed, title: seed.title + " (rettet)" },
      seed,
    );
    assert.equal(saved.audio, seed.audio, seed.id);
    assert.equal(saved.date, seed.date, seed.id);
  }
});
