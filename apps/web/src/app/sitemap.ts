import type { MetadataRoute } from "next";
import { publicPages, site } from "./seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return Object.keys(publicPages).map((path) => ({
    url: new URL(path, site).href,
  }));
}
