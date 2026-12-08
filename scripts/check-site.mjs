import { readFile } from "node:fs/promises";
const [root, site = "kirke", ...flags] = process.argv.slice(2);
if (!root || !["kirke", "skole"].includes(site))
  throw Error("Oppgi URL og kirke eller skole, eventuelt --all-audio");
const base = new URL(root),
  local = ["127.0.0.1", "localhost"].includes(base.hostname);
if (!local && base.protocol !== "https:") throw Error("HTTPS kreves");
const attempts = [];
async function check(name, path, test, init = {}) {
  try {
    const target = new URL(path, base);
    if (target.origin !== base.origin) throw Error("Uventet domene");
    const r = await fetch(target, {
      ...init,
      signal: AbortSignal.timeout(15000),
    });
    try {
      await test(r);
    } finally {
      if (!r.bodyUsed) await r.body?.cancel();
    }
    attempts.push([name, true]);
  } catch (e) {
    attempts.push([name, false, String(e.message).slice(0, 120)]);
  }
}
const status = (r, n = 200) => {
  if (r.status !== n) throw Error("HTTP " + r.status);
};
const render = async (r) => {
  status(r);
  if (!(await r.text()).includes("<main"))
    throw Error("Mangler sidens hovedinnhold");
};
for (const path of [
  "/",
  "/nyheter",
  "/sok?q=test",
  "/nettstedskart",
  ...(site === "kirke"
    ? ["/kalender", "/taler", "/gi-en-gave", "/om-oss"]
    : ["/kurstilbud", "/priser", "/kontakt-oss", "/pamelding"]),
])
  await check(path, path, render);
await check("Ukjent side", "/finnes-ikke-prove-95ae25", (r) => status(r, 404));
await check(
  "Ingen anonym redigering",
  "/admin",
  (r) => {
    if (
      ![303, 307, 308].includes(r.status) ||
      !r.headers.get("location")?.includes("/admin/login")
    )
      throw Error("Mangler innloggingskrav");
  },
  { redirect: "manual" },
);
await check("Blokkert anonym synk", "/api/calendar/sync", (r) =>
  status(r, 403),
);
await check("Nettstedskart", "/sitemap.xml", async (r) => {
  status(r);
  const xml = await r.text();
  if (!xml.includes("<urlset")) throw Error("Ugyldig nettstedskart");
  if (site === "kirke") {
    const article = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => new URL(url))
      .find(url => decodeURI(url.pathname) === "/bibelkvelder-i-bykirken-✨");
    if (!article) throw Error("Bibelkvelder i Bykirken mangler i nettstedskartet");
    await check("Bibelkvelder fra nettstedskartet", article.pathname, async (response) => {
      status(response);
      if (!/<h1\b[^>]*>Bibelkvelder i Bykirken ✨<\/h1>/.test(await response.text()))
        throw Error("Nettstedskartlenken åpnet feil artikkel");
    });
  }
});
if (site === "kirke") {
  await check(
    "Permanent omdirigering til Om oss",
    "/contact",
    (r) => {
      status(r, 308);
      if (new URL(r.headers.get("location") ?? "", base).pathname !== "/om-oss")
        throw Error("Feil mål for omdirigeringen");
    },
    { redirect: "manual" },
  );
  const feed = JSON.parse(
    await readFile(new URL("../data/podcast.json", import.meta.url)),
  );
  await check(
    "RSS-kompatibilitet",
    "/images/stories/media/bykirken.xml",
    async (r) => {
      status(r);
      const s = await r.text();
      if (
        !feed.items.every(
          (i) =>
            s.includes(">" + i.guid + "</guid>") && s.includes(i.enclosure),
        )
      )
        throw Error("En historisk episode mangler");
    },
  );
  const refs = JSON.parse(
    await readFile(new URL("../data/audio-aliases.json", import.meta.url)),
  );
  const paths = Object.keys(refs);
  for (const path of flags.includes("--all-audio")
    ? paths
    : paths.slice(0, 1)) {
    await check(
      "Lydområde " + path,
      path,
      async (r) => {
        status(r, 206);
        if (
          r.headers.get("content-range") !==
            "bytes 0-1023/" + refs[path].length ||
          (await r.arrayBuffer()).byteLength !== 1024
        )
          throw Error("Ugyldig lydområde");
      },
      { headers: { Range: "bytes=0-1023" } },
    );
  }
}
const failed = attempts.filter((x) => !x[1]);
console.log("Bestått:", attempts.length - failed.length, "av", attempts.length);
for (const [name, , reason] of failed) console.error(name, reason);
process.exitCode = failed.length ? 1 : 0;
