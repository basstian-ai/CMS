"use server";

import { requireEditor } from "../../../lib/cms/auth";
import { CmsError, validateItem } from "../../../lib/cms/model";
import { getBaseContent } from "../../../lib/base-content";
import { getSite } from "../../../lib/site";
import type { ContentItem } from "../../../lib/types";
import { DraftPage } from "../forhandsvisning/draft-page";

export async function previewDraft(value: ContentItem) {
  const site = getSite();
  const actor = await requireEditor(site);
  if (!value || typeof value !== "object") return { error: "Ugyldig utkast." };
  if (actor.role === "sermon-publisher" && value.kind !== "sermon") {
    return { error: "Du kan forhåndsvise taler." };
  }
  try {
    const seed = value.kind === "sermon" ? (await getBaseContent(site)).find(item => item.id === value.id) : undefined;
    const draft = validateItem(site, value.id, {
      ...value, title: value.title || "Uten tittel", path: value.path || "/utkast",
    }, seed);
    return { page: await DraftPage({ item: draft }) };
  } catch (error) {
    return { error: error instanceof CmsError ? error.message : "Kunne ikke hente forhåndsvisningen." };
  }
}
