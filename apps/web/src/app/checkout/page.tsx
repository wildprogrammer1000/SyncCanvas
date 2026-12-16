import Checkout from "./checkout";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "모의 결제 | SyncCanvas",
  description:
    "선택한 요금제와 시트 수를 확인하는 모의 결제 화면입니다. 실제 청구는 발생하지 않습니다.",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Checkout />;
}
