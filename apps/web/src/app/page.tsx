import { Landing } from "./marketing";
import { BoardEntry, SessionRedirect } from "./home-entry";
import { site, publicPages, pageMetadata, type PageQuery } from "./seo";

type Props = { searchParams: PageQuery };
function privateView(query: Awaited<PageQuery>) {
  return ["board", "join", "demo", "checkout"].some((key) => key in query);
}
export async function generateMetadata({ searchParams }: Props) {
  return pageMetadata("/", privateView(await searchParams));
}
export default async function Page({ searchParams }: Props) {
  if (privateView(await searchParams)) return <BoardEntry />;
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "SyncCanvas",
        alternateName: "싱크캔버스",
        url: site.href,
        inLanguage: "ko-KR",
      },
      {
        "@type": "WebApplication",
        name: "SyncCanvas",
        alternateName: "싱크캔버스",
        url: site.href,
        description: publicPages["/"].description,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        inLanguage: "ko-KR",
        screenshot: new URL("/workshop.png", site).href,
      },
    ],
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
        }}
      />
      <SessionRedirect />
      <Landing />
    </>
  );
}
