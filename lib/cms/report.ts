import type { Site } from "../types";
import { getText, dbOp, key } from "./persistence";
import { cleanText, fail } from "./model";
type Report = {
  version: number;
  body: string;
  updated: string;
  editor: string;
};
export async function getReport(site: Site): Promise<Report | null> {
  const r = await getText(site, "private:report");
  return r ? JSON.parse(r) : null;
}
export async function writeReport(
  site: Site,
  editor: string,
  expected: unknown,
  body: unknown,
) {
  if (!Number.isSafeInteger(expected) || Number(expected) < 0)
    fail(422, "Ugyldig versjon.");
  const text = cleanText(body, 120000, "Rapport");
  const version = Number(expected) + 1,
    next = JSON.stringify({
      version,
      body: text,
      updated: new Date().toISOString(),
      editor,
    });
  const script =
    "local o=redis.call('GET',KEYS[1]); if (o and cjson.decode(o).version or 0)~=tonumber(ARGV[1]) then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); redis.call('HSET',KEYS[2],ARGV[3],ARGV[2]); return 1";
  const ok = await dbOp(
    site,
    [
      "EVAL",
      script,
      2,
      key(site, "private:report"),
      key(site, "private:report:history"),
      Number(expected),
      next,
      version,
    ],
    true,
    (db) => {
      if (
        (JSON.parse(db["private:report"] ?? "null")?.version ?? 0) !== expected
      )
        return 0;
      db["private:report"] = next;
      db["private:report:history/" + version] = next;
      return 1;
    },
  );
  if (!ok)
    fail(409, "En annen person har endret rapporten. Last siden på nytt.");
}
