import type { MetadataRoute } from "next";
import { site } from "./seo";

export default function robots(): MetadataRoute.Robots {
  // Let crawlers read the noindex directives on non-public routes.
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: new URL("/sitemap.xml", site).href,
  };
}
