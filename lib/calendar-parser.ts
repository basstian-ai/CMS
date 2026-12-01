import ICAL from "ical.js";
import { createHash } from "node:crypto";
import { calendarDescription } from "./calendar-description";
import type { ContentItem } from "./types";

type Event = InstanceType<typeof ICAL.Event>;
type Time = InstanceType<typeof ICAL.Time>;
const day = 86_400_000;
const value = (event: Event, key: string) =>
  String(event.component.getFirstPropertyValue(key) ?? "");
function visible(event: Event) {
  return (
    !["PRIVATE", "CONFIDENTIAL"].includes(
      value(event, "class").toUpperCase(),
    ) &&
    value(event, "status").toUpperCase() !== "CANCELLED" &&
    !!event.summary?.trim() &&
    !/^(busy|opptatt|private event)$/i.test(event.summary.trim())
  );
}
function timestamp(t: Time) {
  if (t.isDate) return t.toString();
  if (t.zone.tzid === "floating")
    throw new Error("Kalenderen inneholder klokkeslett uten tidssone");
  return t.toJSDate().toISOString();
}
export function parseCalendar(text: string, now = new Date()): ContentItem[] {
  if (!text.trimEnd().endsWith("END:VCALENDAR"))
    throw new Error("Ufullstendig kalender");
  const cal = new ICAL.Component(ICAL.parse(text));
  if (cal.name !== "vcalendar") throw new Error("Ugyldig kalender");
  const lo = now.getTime() - 30 * day,
    hi = now.getTime() + 365 * day;
  const events = cal
    .getAllSubcomponents("vevent")
    .map((c) => new ICAL.Event(c, { exceptions: [] }));
  const groups = new Map<string, Map<string, Event>>();
  for (const event of events) {
    if (!event.uid) throw new Error("Arrangement mangler identitet");
    const group = groups.get(event.uid) ?? new Map<string, Event>();
    const k = event.recurrenceId?.toString() || "master";
    if (
      !group.has(k) ||
      Number(value(event, "sequence") || 0) >=
        Number(value(group.get(k)!, "sequence") || 0)
    )
      group.set(k, event);
    groups.set(event.uid, group);
  }
  const items = new Map<string, ContentItem>();
  function add(
    e: Event,
    idTime: Time | undefined,
    start: Time,
    end: Time,
    master?: Event,
  ) {
    if (
      !visible(e) ||
      end.toJSDate().getTime() < lo ||
      start.toJSDate().getTime() > hi
    )
      return;
    const id =
      "gcal-" +
      createHash("sha256")
        .update(e.uid + "|" + (idTime?.toString() || "single"))
        .digest("hex")
        .slice(0, 24);
    items.set(id, {
      id,
      site: "kirke",
      kind: "event",
      path: "/kalender/" + id,
      title: e.summary.trim(),
      summary: e.location?.trim() || "",
      body: calendarDescription(e.description ?? master?.description ?? ""),
      date: timestamp(start),
      end: timestamp(end),
    });
  }
  for (const group of groups.values()) {
    const master = group.get("master");
    const exceptions = Array.from(group.values()).filter((e) =>
      e.isRecurrenceException(),
    );
    if (master && !visible(master)) continue;
    if (master?.isRecurring()) {
      for (const e of exceptions) master.relateException(e);
      const iter = master.iterator();
      let occurrence: Time,
        n = 0;
      while (
        (occurrence = iter.next()) &&
        occurrence.toJSDate().getTime() <= hi
      ) {
        if (++n > 50000) throw new Error("For mange forekomster");
        const d = master.getOccurrenceDetails(occurrence);
        add(d.item, occurrence, d.startDate, d.endDate, master);
      }
    } else if (master) add(master, undefined, master.startDate, master.endDate);
    // En forekomst kan være flyttet inn i vinduet fra en senere dato.
    for (const e of exceptions)
      if (visible(e) && e.startDate)
        add(e, e.recurrenceId, e.startDate, e.endDate, master);
  }
  return [...items.values()].sort(
    (a, b) => a.date!.localeCompare(b.date!) || a.id.localeCompare(b.id),
  );
}
