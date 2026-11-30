import { parseCalendar } from "./calendar-parser";
import snapshot from "../data/calendar.json";
import { dbOp, getText, key, readonlyPreview } from "./cms/persistence";
import type { ContentItem } from "./types";
type Calendar = { checkedAt: string; items: ContentItem[] };
export async function readCalendar(): Promise<Calendar> {
  if (readonlyPreview()) return snapshot as Calendar;
  const stored = await getText("kirke", "calendar");
  return stored ? JSON.parse(stored) : (snapshot as Calendar);
}
export async function syncCalendar() {
  const url = new URL(process.env.GOOGLE_CALENDAR_ICS_URL || "");
  if (
    url.origin !== "https://calendar.google.com" ||
    !url.pathname.startsWith("/calendar/ical/") ||
    url.username ||
    url.password
  )
    throw new Error("Ugyldig Google-kalender");
  const started = new Date();
  const reply = await fetch(url, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!reply.ok || !reply.body) throw new Error("Kalender utilgjengelig");
  const reader = reply.body.getReader(),
    chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > 8_000_000) {
      await reader.cancel();
      throw new Error("For stor kalender");
    }
    chunks.push(value);
  }
  const items = parseCalendar(Buffer.concat(chunks).toString("utf8"), started);
  const script = `local old=redis.call('GET',KEYS[1])
  local previous=tonumber(ARGV[3])
  if old then local d=cjson.decode(old)
    if d.checkedAt >= ARGV[1] then return 0 end
    previous=#d.items
  end
  if tonumber(ARGV[4])==0 or (previous>8 and tonumber(ARGV[4])<previous*0.5) then return -1 end
  redis.call('SET',KEYS[1],ARGV[2])
  return 1`;
  const checkedAt = started.toISOString(),
    payload = JSON.stringify({ checkedAt, items });
  const outcome = await dbOp<number>(
    "kirke",
    [
      "EVAL",
      script,
      1,
      key("kirke", "calendar"),
      checkedAt,
      payload,
      snapshot.items.length,
      items.length,
    ],
    true,
    (db) => {
      const previous: Calendar = db.calendar
        ? JSON.parse(db.calendar)
        : (snapshot as Calendar);
      if (previous.checkedAt >= checkedAt) return 0;
      if (
        !items.length ||
        (previous.items.length > 8 && items.length < previous.items.length / 2)
      )
        return -1;
      db.calendar = payload;
      return 1;
    },
  );
  if (outcome < 0) throw new Error("Uventet bortfall av kalenderhendelser");
  return { count: items.length, updated: outcome === 1 };
}
