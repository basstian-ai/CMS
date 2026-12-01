import { createHash } from "node:crypto";
import type { Site } from "../types";
import { getMap } from "./persistence";
import { activePublisher } from "./auth";
import { changeContent } from "./store";
import { CmsError } from "./model";
export async function runDuePublications(site: Site) {
  const pending = Object.values(await getMap(site, "scheduled")).map(
    (s) =>
      JSON.parse(s) as {
        id: string;
        expected: number;
        actor: string;
        date: string;
      },
  );
  const result = { published: 0, conflicts: 0, requiresReview: 0 };
  for (const job of pending
    .filter((v) => Date.parse(v.date) <= Date.now())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 30)) {
    if (!(await activePublisher(site, job.actor))) {
      result.requiresReview++;
      continue;
    }
    try {
      const requestId =
        "scheduled-" +
        createHash("sha256")
          .update(job.id + ":" + job.expected)
          .digest("hex");
      await changeContent(
        site,
        { id: job.actor, role: "publisher" },
        {
          ...job,
          action: "publish",
          requestId,
          reason: "Planlagt publisering",
        },
      );
      result.published++;
    } catch (e) {
      if (e instanceof CmsError && e.status === 409) result.conflicts++;
      else if (e instanceof CmsError && e.status === 422)
        result.requiresReview++;
      else throw e;
    }
  }
  return result;
}
