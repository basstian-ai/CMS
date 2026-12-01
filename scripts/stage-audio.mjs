// Les den private filkopien lokalt. Manifestet omfatter bare klarert, offentlig lyd.
import { readFile, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { put, head, BlobNotFoundError } from "@vercel/blob";
const dir = process.env.BK_LOCAL_AUDIO_DIR;
if (!dir) throw Error("Sett BK_LOCAL_AUDIO_DIR til den lokale media-katalogen");
const live = process.argv.includes("--upload-approved");
if (live && !process.env.BLOB_READ_WRITE_TOKEN)
  throw Error("Mangler offentlig Blob-lager");
const refs = JSON.parse(
  await readFile(
    fileURLToPath(new URL("../data/audio-aliases.json", import.meta.url)),
    "utf8",
  ),
);
const files = new Map(Object.values(refs).map((i) => [i.filename, i]));
let bytes = 0,
  uploaded = 0;
for (const [name, meta] of files) {
  if (path.basename(name) !== name) throw Error("Ugyldig kildefil");
  const f = path.join(dir, name),
    size = (await stat(f)).size,
    hash = createHash("sha256");
  for await (const chunk of createReadStream(f)) hash.update(chunk);
  if (size !== meta.length || hash.digest("hex") !== meta.sha256)
    throw Error("Avvik i lokal fil: " + name);
  bytes += size;
  if (!live) continue;
  const dst = "legacy/" + meta.sha256 + "/" + name;
  let found;
  try {
    found = await head(dst);
  } catch (e) {
    if (!(e instanceof BlobNotFoundError)) throw e;
  }
  if (!found) {
    await put(dst, createReadStream(f), {
      access: "public",
      contentType: "audio/mpeg",
      multipart: true,
      allowOverwrite: false,
      addRandomSuffix: false,
    });
    uploaded++;
  }
  const target = await head(dst);
  if (target.size !== meta.length) throw Error("Feil objektlengde");
  const range = await fetch(target.url, { headers: { Range: "bytes=0-1023" } });
  if (
    range.status !== 206 ||
    !range.headers.get("content-range")?.endsWith("/" + size)
  ) {
    await range.body?.cancel();
    throw Error("Byte-range feilet for " + name);
  }
  await range.arrayBuffer();
}
console.log(
  "Verifisert",
  files.size,
  "klarerte filer,",
  bytes,
  "byte. Nye opplastinger:",
  uploaded,
);
