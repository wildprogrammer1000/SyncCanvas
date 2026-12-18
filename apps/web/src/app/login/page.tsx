import Home from "../home";
export const metadata = {
  title: "로그인 | SyncCanvas",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Home entry="login" />;
}
