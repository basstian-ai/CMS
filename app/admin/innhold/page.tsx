import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { getBaseContent } from "../../../lib/base-content";
import { getSite } from "../../../lib/site";
import { requireEditor } from "../../../lib/cms/auth";
import { getRevisions } from "../../../lib/cms/store";
import { safeId } from "../../../lib/cms/model";
import { editorFiles } from "../../../lib/cms/media-library";
import EditorForm from "./form";
export default async function EditPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; forkastet?: string }>;
}) {
  const site = getSite(),
    u = await requireEditor(site),
    { id, forkastet } = await searchParams;
  if (id && !safeId(id)) notFound();
  const base = await getBaseContent(site);
  const seed = base.find(i => i.id === id);
  const history = id ? await getRevisions(site, id) : [];
  if (id && !seed && !history.length) notFound();
  return (
    <EditorForm
      key={id ?? "new"}
      library={await editorFiles(site, base)}
      actor={u.id}
      role={u.role}
      seed={seed}
      history={history}
      draftDiscarded={forkastet === "1" && history[0]?.stage === "discarded"}
      item={
        history[0]?.item ??
        seed ?? {
          site,
          id: randomUUID(),
          kind: "post",
          path: "",
          title: "",
          summary: "",
          body: "",
        }
      }
    />
  );
}
