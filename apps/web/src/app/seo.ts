import type { Metadata } from "next";

export const site = new URL(process.env.SITE_URL || "http://127.0.0.1:3100");
export const publicPages = {
  "/": {
    title: "SyncCanvas(싱크캔버스) | 실시간 협업 온라인 화이트보드",
    description:
      "싱크캔버스는 팀이 실시간으로 함께 그리는 온라인 화이트보드입니다. 브레인스토밍부터 디자인 리뷰까지, 링크 공유와 댓글, 버전 복구를 체험해 보세요.",
  },
  "/features": {
    title: "온라인 화이트보드 기능 | 실시간 공동 편집과 링크 공유 · SyncCanvas",
    description:
      "싱크캔버스의 실시간 공동 편집, 프레임, 댓글, 공유 권한, 오프라인 편집과 버전 복원, PNG·SVG 내보내기를 알아보세요.",
  },
  "/guide": {
    title: "온라인 회고 보드 만들기 | SyncCanvas 사용 가이드",
    description:
      "싱크캔버스에서 팀 회고 보드를 만들고 동료를 초대하는 방법을 알아보세요. 도형 배치부터 공유 설정과 결과물 저장까지 단계별로 안내합니다.",
  },
  "/docs": {
    title: "기술 문서 | SyncCanvas",
    description:
      "SyncCanvas 시스템 다이어그램, 아키텍처 결정 기록(ADR), API 설계서와 데이터 모델을 살펴보세요.",
  },
  "/pricing": {
    title: "요금제 비교 | SyncCanvas",
    description:
      "개인용 Starter, 시트를 추가할 수 있는 Team, 조직용 Enterprise의 편집 시트 수와 월간·연간 요금을 비교하세요.",
  },
};
export type PageQuery = Promise<Record<string, string | string[] | undefined>>;

export function pageMetadata(
  path: keyof typeof publicPages,
  privateView: boolean,
): Metadata {
  const { title, description } = publicPages[path];
  const image = new URL("/share.png", site).href;
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: privateView ? { index: false, follow: false } : undefined,
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "SyncCanvas",
      locale: "ko_KR",
      url: path,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: "SyncCanvas — 팀과 함께 그리는 실시간 화이트보드",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
