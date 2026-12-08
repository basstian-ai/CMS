import { SitePage } from "../../../components/public/page-content";
import { normalized } from "../../../components/public/content";
import { publicDestination } from "../../../lib/cms/addresses";
import { hideRetiredMedia } from "../../../lib/media";
import { getPublicContent } from "../../../lib/public-data";
import type { ContentItem } from "../../../lib/types";

export async function DraftPage({ item }: { item: ContentItem }) {
  const [published, [draft]] = await Promise.all([
    getPublicContent(), hideRetiredMedia(item.site, [item]),
  ]);
  const items = [draft, ...published.items.filter(other =>
    other.id !== draft.id && normalized(other.path) !== normalized(draft.path)
  )];
  return <SitePage available={{ ...published, items }} path={publicDestination(draft.path)} query={{}} preview />;
}
