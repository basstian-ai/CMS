// Creates a minimal personal grant. The raw token is written only to a private file.
import { readFile, writeFile, rename } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
const [id, client, ...shareIds] = process.argv.slice(2);
if (!id || !["codex", "chatgpt", "claude"].includes(client))
  throw new Error(
    "Bruk: node scripts/cms-assistant.mjs <bruker> codex|chatgpt|claude [delbar-innholds-ID ...]",
  );
const dir = path.resolve(process.env.BK_CMS_LOCAL_DIR ?? ".bk-local"),
  list = path.join(dir, "users.json");
const users = JSON.parse(await readFile(list, "utf8")),
  u = users.find((u) => u.id === id);
if (!u || !Object.keys(u.sites ?? {}).length)
  throw new Error("Bruk en eksisterende redaktør.");
u.assistants ??= [];
if (u.assistants.some((a) => a.client === client))
  throw new Error("Denne tilkoblingen finnes allerede.");
if (shareIds.some((s) => !/^[-\w.:]{1,180}$/.test(s)))
  throw new Error("Ugyldig innholds-ID.");
const token = randomBytes(32).toString("base64url");
const storage = path.join(dir, id + "." + client + ".token.txt");
await writeFile(storage, token, { mode: 0o600, flag: "wx" });
u.assistants.push({
  client,
  tokenHash: createHash("sha256").update(token).digest("hex"),
  shareIds,
});
const tmp = list + "." + randomBytes(6).toString("hex");
await writeFile(tmp, JSON.stringify(users), { mode: 0o600, flag: "wx" });
await rename(tmp, list);
console.log("Personlig nøkkel opprettet i " + storage);
