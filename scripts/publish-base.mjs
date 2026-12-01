// Installer den kontrollerte basisutgaven i Upstash. Redaktørens revisjoner ligger separat.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const site = process.env.BK_SITE || "kirke",
  env = process.env.BK_IMPORT_ENV;
if (
  !["kirke", "skole"].includes(site) ||
  !["preview", "production", "local"].includes(env)
)
  throw Error("Sett BK_IMPORT_ENV og BK_SITE eksplisitt");
const prefix = "bk:v1:" + env + ":" + site + ":base:";
const location =
  process.env["BK_" + site.toUpperCase() + "_UPSTASH_REDIS_REST_URL"] ||
  process.env.UPSTASH_REDIS_REST_URL ||
  process.env.KV_REST_API_URL;
const token =
  process.env["BK_" + site.toUpperCase() + "_UPSTASH_REDIS_REST_TOKEN"] ||
  process.env.UPSTASH_REDIS_REST_TOKEN ||
  process.env.KV_REST_API_TOKEN;
if (!location?.startsWith("https://") || !token)
  throw Error("Velg riktig Upstash-mål");
async function cmd(...args) {
  const r = await fetch(location, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(12000),
  });
  const result = await r.json();
  if (!r.ok || result.error) throw Error("Lagringen mislyktes");
  return result.result;
}
const base = JSON.parse(
  await readFile(new URL("../data/" + site + ".json", import.meta.url), "utf8"),
);
const map = new Map(base.map((i) => [i.id, i]));
if (map.size !== base.length || base.some((i) => i.site !== site))
  throw Error("Ugyldig datasett");
const previous = await cmd("GET", prefix + "active");
if (previous) {
  const raw = await cmd("GET", prefix + "release:" + previous);
  if (!raw) throw Error("Mangler aktiv basisutgave");
  for (const i of JSON.parse(raw)) {
    if (JSON.stringify(map.get(i.id)) !== JSON.stringify(i))
      throw Error(
        "Eksisterende rad er endret eller fjernet. Bruk en godkjent CMS-revisjon: " +
          i.id,
      );
  }
}
const data = JSON.stringify(base),
  digest = createHash("sha256").update(data).digest("hex");
console.log(site, env, base.length, "dokumenter. Fingeravtrykk:", digest);
if (process.argv.includes("--apply") && previous !== digest) {
  await cmd("SET", prefix + "release:" + digest, data, "NX");
  const result = await cmd(
    "EVAL",
    "if (redis.call('GET',KEYS[1]) or '')~=ARGV[1] then return 0 end;redis.call('SET',KEYS[1],ARGV[2]);return 1",
    1,
    prefix + "active",
    previous || "",
    digest,
  );
  if (result !== 1)
    throw Error(
      "En annen import ble fullført i mellomtiden. Kjør kontrollen på nytt.",
    );
  console.log("Ny basisutgave aktivert.");
}
