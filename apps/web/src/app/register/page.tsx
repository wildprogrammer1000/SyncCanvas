import Home from "../home";
export const metadata = {
  title: "회원가입 | SyncCanvas",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Home entry="register" />;
}
