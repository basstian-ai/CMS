import { PublicPage, pageMetadata } from "@/components/public/page-content";
import type { Query } from "@/components/public/content";

type Props = { searchParams: Promise<Query> };
export async function generateMetadata({ searchParams }: Props) {
  return pageMetadata("/", await searchParams);
}
export default async function Page({ searchParams }: Props) {
  return <PublicPage path="/" query={await searchParams} />;
}
