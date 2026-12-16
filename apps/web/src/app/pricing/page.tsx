import Pricing from "./pricing";
import { pageMetadata, type PageQuery } from "../seo";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: PageQuery;
}) {
  return pageMetadata("/pricing", "space" in (await searchParams));
}
export default function Page() {
  return <Pricing />;
}
