import { PublicPage, pageMetadata } from "@/components/public/page-content";
import type { Query } from "@/components/public/content";

type Props = {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Query>;
};
const pathFrom = (slug: string[]) =>
  "/" + slug.map((s) => encodeURIComponent(s)).join("/");
export async function generateMetadata({ params, searchParams }: Props) {
  return pageMetadata(pathFrom((await params).slug), await searchParams);
}
export default async function Page({ params, searchParams }: Props) {
  return (
    <PublicPage
      path={pathFrom((await params).slug)}
      query={await searchParams}
    />
  );
}
