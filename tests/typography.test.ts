import { test, expect } from "vitest";
import { chromium, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("두 편집자의 서체 미리보기·부분 서식·스타일·대체·줄바꿈과 내보내기", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const [p, q] = (await Promise.all([
      browser.newPage(),
      browser.newPage(),
    ])) as [Page, Page];
    const url = "http://127.0.0.1:3100/?board=test-" + crypto.randomUUID();
    const button = (page: Page, name: string) =>
      page.getByRole("button", { name, exact: true });
    const label = (name: string, page = p) =>
      page.getByLabel(name, { exact: true });
    await q.route("**/NotoSerifKR-v1.woff2", (route) => route.abort());
    for (const page of [p, q]) {
      page.setDefaultTimeout(8000);
      await page.addInitScript(() => {
        Object.defineProperty(window, "queryLocalFonts", {
          value: () => {
            throw Error("local fonts");
          },
        });
      });
      await page.goto(url);
      await button(page, "편집자로 시작").click();
      await page.getByText("실시간 연결됨").waitFor();
    }
    const text = "한글 타이포그래피 테스트 ABC";
    const add = async (value: string, y: number) => {
      await button(p, "텍스트 추가").click();
      await p.locator("canvas").click({ position: { x: 170, y } });
      await label("텍스트 입력").fill(value);
      await label("텍스트 입력").press("Enter");
    };
    await add(text, 240);
    await button(q, text).click();
    await p.getByText("서체 검색 · 미리보기").click();
    await button(p, "Noto Serif KR · 가나다 Aa").hover();
    expect(await label("폰트", q).inputValue()).toBe("noto");
    await button(p, "Noto Serif KR · 가나다 Aa").click();
    await q.getByText(/불러오기 실패/).waitFor();
    await q.unroute("**/NotoSerifKR-v1.woff2");
    await button(q, "다시 시도").click();
    await q.getByText(/불러오기 실패/).waitFor({ state: "hidden" });
    const number = async (name: string, n: number) => {
      await label(name).fill(String(n));
      await label(name).press("Enter");
    };
    await number("글자 크기", 16);
    await label("상자").selectOption("height");
    await number("상자 너비", 92);
    await expect.poll(() => label("글자 크기", q).inputValue()).toBe("16");
    await p.getByText("부분 서식", { exact: true }).click();
    await label("서식 범위").selectText();
    await label("서식 범위").press("Home");
    await label("서식 범위").press("Shift+ArrowRight");
    await label("서식 범위").press("Shift+ArrowRight");
    await label("부분 굵기").selectOption("700");
    await p.getByText("보드 스타일", { exact: true }).click();
    await label("스타일 이름").fill("본문");
    await button(p, "현재 서식으로 만들기").click();
    await add("Subtitle", 440);
    await p.getByText("보드 스타일", { exact: true }).click();
    await label("스타일 적용").selectOption({ label: "본문" });
    expect(await label("글자 크기").inputValue()).toBe("16");
    await number("글자 크기", 18);
    await button(p, "연결된 텍스트 일괄 갱신").click();
    await expect.poll(() => label("글자 크기", q).inputValue()).toBe("18");
    await p.getByText("사용 서체 · 일괄 대체").click();
    await label("myeongjo 대체").selectOption("code");
    await expect.poll(() => label("폰트", q).inputValue()).toBe("code");
    await button(p, "실행 취소").click();
    await expect.poll(() => label("폰트", q).inputValue()).toBe("myeongjo");
    await button(p, "내보내기").click();
    const download = p.waitForEvent("download");
    await button(p, "SVG 저장").click();
    const svg = await readFile(await (await download).path(), "utf8");
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('font-size="18"');
    expect(svg).not.toContain("textLength");
    expect(svg.match(/<text /g)!.length).toBeGreaterThan(3);
  } finally {
    await browser.close();
  }
}, 45000);
