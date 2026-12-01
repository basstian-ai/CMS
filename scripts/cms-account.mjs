// Generates personal accounts on the operator's machine. Secrets go to a private file.
import { randomBytes, scryptSync } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
const [id, role, sitesArg = "kirke", ...flags] = process.argv.slice(2);
if (
  !id ||
  !/^[a-z0-9][a-z0-9@._+-]{1,79}$/i.test(id) ||
  !["writer", "publisher", "reader"].includes(role) ||
  sitesArg.split(",").some((s) => !["kirke", "skole"].includes(s))
) {
  console.error(
    "Bruk: node scripts/cms-account.mjs <personlig-id> writer|publisher|reader kirke[,skole] [--reports]",
  );
  process.exit(1);
}
const dir = path.resolve(process.env.BK_CMS_LOCAL_DIR ?? ".bk-local");
await mkdir(dir, { recursive: true, mode: 0o700 });
const target = path.join(dir, "users.json");
let users = [];
try {
  users = JSON.parse(await readFile(target, "utf8"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
if (users.some((u) => u.id === id))
  throw new Error(
    "ID-en finnes. Velg eksisterende konto i listen for å administrere tilgang.",
  );
if (
  flags.some((f) => f !== "--reports") ||
  (role === "reader" && !flags.includes("--reports"))
)
  throw new Error("Ukjent argument.");
const password = randomBytes(24).toString("base64url"),
  salt = randomBytes(16).toString("hex");
const bits = Array.from(randomBytes(20), (x) =>
  x.toString(2).padStart(8, "0"),
).join("");
const totp = bits
  .match(/.{5}/g)
  .map((x) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[parseInt(x, 2)])
  .join("");
const groups = flags.includes("--reports") ? { kirke: ["reports"] } : {};
const sites =
  role === "reader"
    ? {}
    : Object.fromEntries(sitesArg.split(",").map((s) => [s, role]));
users.push({
  id,
  name: id,
  sites,
  groups,
  password: salt + ":" + scryptSync(password, salt, 64).toString("hex"),
  totp,
});
const file = path.join(dir, id + ".innlogging.txt");
await writeFile(
  file,
  [
    "Bruker: " + id,
    "Passord: " + password,
    "TOTP-nøkkel: " + totp,
    "Registrer tidsbasert engangskode (6 sifre / 30 s) i autentiseringsappen.",
  ].join("\n"),
  { mode: 0o600, flag: "wx" },
);
const tmp = target + "." + randomBytes(6).toString("hex");
await writeFile(tmp, JSON.stringify(users), { mode: 0o600, flag: "wx" });
await rename(tmp, target);
console.log("Konto opprettet. Privat innloggingsinformasjon ligger i " + file);
