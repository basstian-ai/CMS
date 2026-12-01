// Kjør ved skrivefrys. Privat backup inneholder godkjenningslogg og skjermet innhold.
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
const [mode, file] = process.argv.slice(2),
  site = process.env.BK_SITE || "kirke",
  env = process.env.BK_BACKUP_ENV;
if (
  !file ||
  !["export", "restore", "verify"].includes(mode) ||
  !["kirke", "skole"].includes(site) ||
  !["local", "preview", "production"].includes(env)
)
  throw Error("Bruk BK_BACKUP_ENV med export|verify|restore og filbane");
const key = Buffer.from(process.env.BK_BACKUP_KEY || "", "base64");
if (key.length !== 32)
  throw Error(
    "BK_BACKUP_KEY må være en separat base64-kodet nøkkel på 32 byte",
  );
const uid = "bk:v1:" + env + ":" + site + ":",
  service = "bk-site-v1:" + env + ":" + site + ":";
const header = Buffer.from("BK01");
function seal(plain) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([header, iv, c.getAuthTag(), data]);
}
function open(data) {
  if (!data.subarray(0, 4).equals(header)) throw Error("Ukjent format");
  const d = createDecipheriv("aes-256-gcm", key, data.subarray(4, 16));
  d.setAuthTag(data.subarray(16, 32));
  return JSON.parse(
    Buffer.concat([d.update(data.subarray(32)), d.final()]).toString(),
  );
}
function redisCredential(field) {
  if (mode === "restore")
    return process.env["BK_RESTORE_UPSTASH_REDIS_REST_" + field];
  return (
    process.env["BK_" + site.toUpperCase() + "_UPSTASH_REDIS_REST_" + field] ||
    process.env["UPSTASH_REDIS_REST_" + field] ||
    process.env["KV_REST_API_" + field]
  );
}
const url = redisCredential("URL"), token = redisCredential("TOKEN");
async function cmd(...args) {
  if (!url?.startsWith("https://") || !token)
    throw Error("Mangler dedikert Redis-tilkobling");
  const r = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw Error("Redis-operasjon feilet: " + args[0]);
  return j.result;
}
async function capture() {
  const rows = {},
    keys = new Set();
  for (const prefix of [uid, service]) {
    let cursor = "0";
    do {
      const [next, batch] = await cmd(
        "SCAN",
        cursor,
        "MATCH",
        prefix + "*",
        "COUNT",
        200,
      );
      cursor = String(next);
      for (const k of batch) {
        const suffix = k.slice(prefix.length);
        if (!/^(session|limit|contact|totp|oauth|request):/.test(suffix))
          keys.add(k);
      }
    } while (cursor !== "0");
  }
  for (const k of [...keys].sort()) {
    const type = await cmd("TYPE", k);
    if (type === "string") rows[k] = [type, await cmd("GET", k)];
    else if (type === "hash") {
      const values = await cmd("HGETALL", k);
      const fields = [];
      for (let i = 0; i < values.length; i += 2)
        fields.push([values[i], values[i + 1]]);
      rows[k] = [type, fields.sort(([a], [b]) => a.localeCompare(b)).flat()];
    } else if (type === "list") rows[k] = [type, await cmd("LRANGE", k, 0, -1)];
    else if (type === "zset")
      rows[k] = [type, await cmd("ZRANGE", k, 0, -1, "WITHSCORES")];
    else throw Error("Ukjent datatype. Eksporten er stoppet.");
  }
  return rows;
}
function hash(v) {
  return createHash("sha256").update(JSON.stringify(v)).digest("hex");
}
if (mode === "export") {
  const rows = await capture();
  if (hash(rows) !== hash(await capture()))
    throw Error(
      "Kilden ble endret under eksport. Hold skriverne stengt og prøv igjen.",
    );
  await writeFile(
    file,
    seal(
      JSON.stringify({
        site,
        env,
        rows,
        hash: hash(rows),
        exported: new Date().toISOString(),
      }),
    ),
    { mode: 0o600, flag: "wx" },
  );
  console.log("Kryptert eksport opprettet. Nøkler:", Object.keys(rows).length);
} else {
  const d = open(await readFile(file));
  if (d.site !== site || d.env !== env || hash(d.rows) !== d.hash)
    throw Error("Feil nettsted, miljø eller integritet");
  if (mode === "restore") {
    if (
      process.env.BK_RESTORE_EMPTY_DB !== "yes" ||
      Number(await cmd("DBSIZE")) !== 0
    )
      throw Error(
        "Gjenoppretting krever en bekreftet, tom og isolert måldatabase",
      );
    for (const [k, [t, v]] of Object.entries(d.rows)) {
      if (!k.startsWith(uid) && !k.startsWith(service))
        throw Error("Uventet nøkkel");
      if (t === "string") await cmd("SET", k, v);
      else if (t === "hash") await cmd("HSET", k, ...v);
      else if (t === "list") await cmd("RPUSH", k, ...v);
      else if (t === "zset") {
        const pairs = [];
        for (let i = 0; i < v.length; i += 2) pairs.push(v[i + 1], v[i]);
        await cmd("ZADD", k, ...pairs);
      } else throw Error("Ukjent datatype");
    }
    if (hash(await capture()) !== d.hash)
      throw Error("Kontroll etter restore feilet. Hold målet isolert.");
  }
  console.log("Kontrollert", Object.keys(d.rows).length, "nøkler i", site, env);
}
