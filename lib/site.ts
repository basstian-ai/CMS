import type { Site } from "./types";
export function getSite(): Site {
  const site = process.env.BK_SITE || "kirke";
  if (site !== "skole" && site !== "kirke") throw new Error("Ugyldig BK_SITE");
  return site;
}
export function publicOrigin() {
  return getSite() === "kirke"
    ? "https://www.bykirken.no"
    : "https://www.bykirkenkulturskole.no";
}
