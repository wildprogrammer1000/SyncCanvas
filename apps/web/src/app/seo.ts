import type { Metadata } from "next";

export const site = new URL(process.env.SITE_URL || "http://127.0.0.1:3100");
export const publicPages = {
  "/": {
    title: "SyncCanvas | 실시간 협업 화이트보드",
    description:
      "SyncCanvas에서 도형과 텍스트로 아이디어를 정리하세요. 팀원의 커서를 보며 실시간으로 공동 편집하고, 링크로 보드를 공유할 수 있습니다.",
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
