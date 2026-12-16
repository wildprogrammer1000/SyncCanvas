import Home from "./home";
import { pageMetadata, type PageQuery } from "./seo";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: PageQuery;
}) {
  const query = await searchParams;
  return pageMetadata(
    "/",
    ["board", "join", "demo", "checkout"].some((key) => key in query),
  );
}

export default function Page() {
  return <Home />;
}
