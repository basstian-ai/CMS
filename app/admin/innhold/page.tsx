import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { getBaseContent } from "../../../lib/base-content";
import { getSite } from "../../../lib/site";
import { requireEditor } from "../../../lib/cms/auth";
import { getHeads, getRevisions } from "../../../lib/cms/store";
import { getMap } from "../../../lib/cms/persistence";
import { canonicalPath, isOwnNewSermon, safeId } from "../../../lib/cms/model";
import { isSectionPage } from "../../../lib/cms/addresses";
import { editorFiles } from "../../../lib/cms/media-library";
import { defaultMenuFor, defaultWelcome } from "../../../lib/site-sections";
import type { ContentItem } from "../../../lib/types";
import EditorForm from "./form";

type Params = {
  id?: string;
  type?: string;
  del?: string;
  handling?: string;
  v?: string;
  forkastet?: string;
};
export default async function EditPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const site = getSite();
  const user = await requireEditor(site);
  const { id, type, del, handling, v, forkastet } = await searchParams;
  const sermonOnly = user.role === "sermon-publisher";
  if (id && !safeId(id)) notFound();
  if (sermonOnly && !id && (type !== "sermon" || del)) notFound();
  const [base, heads, routes] = await Promise.all([
    getBaseContent(site),
    getHeads(site),
    getMap(site, "routes"),
  ]);
  const section =
    !id && (del === "forside" || del === "hovedmeny") ? del : undefined;
  const sectionPath = "/" + section;
  if (section && !id) {
    const existing =
      heads.find(
        (h) =>
          (h.stage !== "discarded" || h.publishedVersion !== null) &&
          isSectionPage(h.item) &&
          canonicalPath(h.item.path) === sectionPath,
      )?.item ??
      base.find(
        (i) => isSectionPage(i) && canonicalPath(i.path) === sectionPath,
      );
    if (existing)
      redirect("/admin/innhold?id=" + encodeURIComponent(existing.id));
  }
  const contentId = id ?? (section ? "redaksjon-" + section : randomUUID());
  const seed = base.find((i) => i.id === contentId);
  const history = id || section ? await getRevisions(site, contentId) : [];
  if (id && !seed && !history.length) notFound();
  if (sermonOnly && id && (seed || !history[0] ||
    !isOwnNewSermon(history[0], user.id) ||
    history.some(revision => revision.stage === "published"))) notFound();
  const initial: ContentItem = {
    site,
    id: contentId,
    kind:
      section || type === "page"
        ? "page"
        : type === "sermon"
          ? "sermon"
          : "post",
    title: "",
    summary: "",
    body: "",
    path: section ? sectionPath : "",
    ...(section === "forside" && defaultWelcome(site)),
    ...(section === "hovedmeny" && {
      title: "Hovedmeny",
      links: defaultMenuFor(site).map(([url, label]) => ({ url, label })),
    }),
  };
  const item = history[0]?.item ?? seed ?? initial;
  const occupied = new Set([
    ...base.filter((i) => i.id !== contentId).map((i) => canonicalPath(i.path)),
    ...heads
      .filter((h) => h.item.id !== contentId && h.stage !== "discarded")
      .map((h) => canonicalPath(h.item.path)),
    ...Object.entries(routes)
      .filter(([, owner]) => owner !== contentId)
      .map(([path]) => canonicalPath(path)),
  ]);
  return (
    <EditorForm
      key={contentId}
      actor={user.id}
      role={user.role}
      item={item}
      seed={seed}
      occupied={[...occupied]}
      history={history}
      library={await editorFiles(site, base, sermonOnly ? user.id : undefined)}
      section={
        section ??
        (isSectionPage(item) ? canonicalPath(item.path).slice(1) : undefined)
      }
      feedback={
        history[0] && String(history[0].number) === v ? handling : undefined
      }
      draftDiscarded={forkastet === "1" && history[0]?.stage === "discarded"}
    />
  );
}
