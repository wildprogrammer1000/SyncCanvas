import Analytics from "./analytics";
import "./globals.css";
import { site } from "./seo";
export const metadata = {
  metadataBase: site,
  applicationName: "SyncCanvas",
  title: "SyncCanvas",
};
export const viewport = { themeColor: "#5946df" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
