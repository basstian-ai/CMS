import { readFileSync, writeFileSync } from "node:fs";
import { parseCalendar } from "../lib/calendar-parser";
const source = process.argv[2];
if (!source) throw new Error("Oppgi lokal ICS-fil");
const asOf = new Date(process.argv[3] || Date.now());
const items = parseCalendar(readFileSync(source, "utf8"), asOf);
writeFileSync(
  "data/calendar.json",
  JSON.stringify({ checkedAt: asOf.toISOString(), items }, null, 2) + "\n",
);
console.log(items.length + " arrangementer i kontrollert uttrekk");
