import Home from "../home";
export const metadata = {
  title: "내 보드 | SyncCanvas",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Home entry="dashboard" />;
}
