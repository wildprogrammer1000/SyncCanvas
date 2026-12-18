import "./globals.css";
import { site } from "./seo";
export const metadata = {
  metadataBase: site,
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NAVER_SITE_VERIFICATION
      ? { "naver-site-verification": process.env.NAVER_SITE_VERIFICATION }
      : undefined,
  },
  applicationName: "SyncCanvas",
  title: "SyncCanvas",
};
export const viewport = { themeColor: "#5946df" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
