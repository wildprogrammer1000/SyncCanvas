import { expect, test } from "vitest";
const base = process.env.TEST_WEB_URL || "http://127.0.0.1:3100";
async function read(route: string) {
  const res = await fetch(base + route, {
    headers: { "User-Agent": "Twitterbot/1.0" },
  });
  expect(res.status).toBe(200);
  return res.text();
}
test("공개 페이지: 검색 메타데이터, 공유 이미지, 파비콘과 사이트맵", async () => {
  const sitemap = await read("/sitemap.xml");
  expect(sitemap.match(/<loc>/g)).toHaveLength(3);
  expect(await read("/robots.txt")).toContain("/sitemap.xml");
  for (const route of ["/", "/pricing", "/docs"]) {
    const html = await read(route);
    expect(html).toContain('rel="canonical"');
    expect(html).toContain('name="description"');
    expect(html).toContain('property="og:image"');
    expect(html).toContain('name="twitter:card"');
    expect(html).not.toContain('name="robots" content="noindex');
    expect(html).toContain('rel="apple-touch-icon"');
    if (route === "/pricing") expect(html).toContain("<h2>Enterprise</h2>");
  }
  for (const asset of [
    "/favicon.ico",
    "/icon.svg",
    "/apple-icon.png",
    "/share.png",
  ]) {
    const res = await fetch(base + asset);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^image\//);
  }
}, 20000);
test("보드, 초대, 데모, 계정별 요금제와 결제는 검색 제외", async () => {
  for (const route of [
    "/?board=private",
    "/?join=1",
    "/?demo=1",
    "/pricing?space=private",
    "/checkout",
  ]) {
    expect(await read(route)).toContain(
      'name="robots" content="noindex, nofollow"',
    );
  }
}, 20000);
