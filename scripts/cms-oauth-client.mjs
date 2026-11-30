import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
const [id, name, callback, ...shareIds] = process.argv.slice(2);
if (!id || !["codex", "chatgpt", "claude"].includes(name) || !callback)
  throw new Error(
    "Bruk: node scripts/cms-oauth-client.mjs <personlig-id> codex|chatgpt|claude <eksakt-HTTPS-returadresse> [delbar-innholds-ID ...]",
  );
const redirect = new URL(callback);
if (
  redirect.protocol !== "https:" ||
  redirect.username ||
  redirect.password ||
  redirect.hash
)
  throw new Error("Bruk klientens eksakte HTTPS-returadresse uten fragment.");
if (shareIds.some((s) => !/^[-\w.:]{1,180}$/.test(s)))
  throw new Error("Ugyldig innholds-ID.");
const dir = path.resolve(process.env.BK_CMS_LOCAL_DIR ?? ".bk-local"),
  clientFile = path.join(dir, "oauth-clients.json"),
  accounts = path.join(dir, "users.json");
const users = JSON.parse(await readFile(accounts, "utf8")),
  u = users.find((u) => u.id === id);
if (!u || !Object.keys(u.sites ?? {}).length)
  throw new Error("Bruk en eksisterende redaktør.");
let clients = [];
try {
  clients = JSON.parse(await readFile(clientFile, "utf8"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
async function replace(file, data) {
  const tmp = file + "." + randomBytes(4).toString("hex");
  await writeFile(tmp, JSON.stringify(data), { mode: 0o600, flag: "wx" });
  await rename(tmp, file);
}
const cid = "bk-" + name;
let c = clients.find((x) => x.id === cid);
if (!c) {
  const secret = randomBytes(32).toString("base64url");
  c = {
    id: cid,
    name,
    secretHash: createHash("sha256").update(secret).digest("hex"),
    redirects: [redirect.href],
  };
  await writeFile(path.join(dir, cid + ".client-secret.txt"), secret, {
    mode: 0o600,
    flag: "wx",
  });
  clients.push(c);
  await replace(clientFile, clients);
} else if (!c.redirects.includes(redirect.href)) {
  c.redirects.push(redirect.href);
  await replace(clientFile, clients);
}
u.assistants ??= [];
let binding = u.assistants.find((a) => a.client === name);
if (!binding) {
  binding = { client: name };
  u.assistants.push(binding);
}
binding.oauthClientId = cid;
binding.shareIds = shareIds;
await replace(accounts, users);
console.log(
  "Klient-ID " +
    cid +
    " er registrert for " +
    id +
    ". Privat klienthemmelighet og konfigurasjon ligger i " +
    dir,
);
