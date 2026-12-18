import { chromium } from "@playwright/test";
import { expect, test } from "vitest";

test("기술 문서: 비회원 진입, 목차 이동과 모바일 열람", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    await page.goto(process.env.TEST_WEB_URL || "http://127.0.0.1:3100");
    await page
      .getByRole("navigation", { name: "주 메뉴" })
      .getByRole("link", { name: "기술 문서" })
      .click();
    await page.getByRole("heading", { name: "시스템 다이어그램" }).waitFor();
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const toc = page.getByRole("navigation", { name: "문서 목차" });
      for (const id of ["adr", "api", "data", "architecture"]) {
        const link = toc.locator(`a[href="#${id}"]`);
        await link.click();
        await expect
          .poll(() => link.getAttribute("aria-current"))
          .toBe("location");
        const top = await page
          .locator("#" + id)
          .evaluate((el) => el.getBoundingClientRect().top);
        expect(top).toBeGreaterThan(60);
        expect(top).toBeLessThan(180);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
    await page.locator('a[href="#api"]').click();
    const versions = page.locator("summary").filter({ hasText: "버전 기록" });
    const restore = page.getByText("/boards/:id/versions/:key/restore", {
      exact: true,
    });
    await versions.click();
    await restore.waitFor({ state: "hidden" });
    await versions.click();
    await restore.waitFor();
  } finally {
    await browser.close();
  }
}, 30000);
