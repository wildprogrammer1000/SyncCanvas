import { test, expect } from "vitest";
import { chromium } from "@playwright/test";

test("고해상도 편집: 배율별 이동, Esc, 변형, 겹침, 한글 조합 및 재접속", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1260, height: 800 },
      deviceScaleFactor: 2,
    });
    page.setDefaultTimeout(6500);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const canvas = page.locator("canvas");
    const click = (x: number, y: number) =>
      canvas.click({ position: { x, y } });
    async function enter() {
      await button("편집자로 시작").click();
      await page.getByText("실시간 연결됨").waitFor();
    }
    await page.goto("http://127.0.0.1:3100/?board=test-" + crypto.randomUUID());
    await enter();
    const box = (await canvas.boundingBox())!;
    const move = (x: number, y: number) =>
      page.mouse.move(box.x + x, box.y + y, { steps: 4 });
    async function drag(
      x: number,
      y: number,
      dx: number,
      dy: number,
      cancel = false,
    ) {
      await move(x, y);
      await page.mouse.down();
      await move(x + dx, y + dy);
      if (cancel) await page.keyboard.press("Escape");
      await page.mouse.up();
    }
    await button("사각형 추가").click();
    await click(500, 366);
    await button("선택").click();
    const metric = async (text: string) =>
      page.locator(".metrics").getByText(text, { exact: true }).waitFor();
    for (const z of [0.25, 1, 4]) {
      await button("원점으로").click();
      if (z !== 1) {
        const dir = z === 4 ? "확대" : "축소";
        await button(dir).click();
        await button(dir).click();
      }
      await click(500, 366);
      await metric("X 500");
      await drag(500, 366, 20 * z, 8 * z, true);
      await metric("X 500");
      await drag(500, 366, 20 * z, 8 * z);
      await metric("X 520");
      await metric("Y 374");
      await drag(500 + 20 * z, 366 + 8 * z, -20 * z, -8 * z);
      await metric("X 500");
    }
    await button("원점으로").click();
    await drag(560, 406, 30, 20);
    await metric("W 150");
    await metric("H 100");
    await drag(515, 300, 76, 76);
    await metric("회전 90°");
    await button("복제").click();
    await button("삭제").click();
    await button("원 추가").click();
    await click(515, 376);
    await button("선택").click();
    await click(515, 376);
    await metric("W 64");
    await button("뒤로").click();
    await click(515, 376);
    await metric("W 150");
    await button("선 추가").click();
    await drag(220, 190, 145, 70);
    await button("텍스트 추가").click();
    await click(330, 500);
    const input = page.getByLabel("텍스트 입력");
    await input.fill("한글 화면");
    await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
    expect(await input.isVisible()).toBe(true);
    await input.press("Enter");
    await button("한글 화면").waitFor();
    await canvas.dblclick({ position: { x: 350, y: 510 } });
    await input.fill("한글 화면 흐름");
    await input.press("Enter");
    await button("한글 화면 흐름").waitFor();
    await move(515, 376);
    await page.mouse.wheel(0, -2000);
    await expect.poll(() => button("배율 초기화").textContent()).toBe("400%");
    await click(515, 376);
    await metric("W 150");
    await canvas.dispatchEvent("wheel", {
      deltaY: Math.log(4) / 0.002,
      clientX: box.x + 515,
      clientY: box.y + 376,
    });
    await expect.poll(() => button("배율 초기화").textContent()).toBe("100%");
    await button("전체 보기").click();
    await page.getByText("실시간 연결됨").waitFor();
    await page.reload();
    await enter();
    await button("한글 화면 흐름").waitFor();
    await click(515, 376);
    await metric("W 150");
    await metric("회전 90°");
    expect(await page.locator(".layers button[data-row]").count()).toBe(4);
  } finally {
    await browser.close();
  }
}, 45000);
