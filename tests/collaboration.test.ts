import { chromium, type Page } from "@playwright/test";
import { test, expect } from "vitest";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
test("별도 두 탭에서 커서 좌표, 동시 색·이동, 개인 이력, 삭제 중 이동", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const url = "http://127.0.0.1:3100/?board=test-" + crypto.randomUUID();
    const [a, b] = await Promise.all(
      [1, 2].map(async () => {
        const p = await browser.newPage({
          viewport: { width: 1260, height: 800 },
        });
        p.setDefaultTimeout(7000);
        await p.goto(url);
        await button(p, "편집자로 시작").click();
        await p.getByText("실시간 연결됨").waitFor();
        return p;
      }),
    );
    await a.getByLabel("참여자 2명").waitFor();
    const rect = (await a.locator("canvas").boundingBox())!;
    const move = (x: number, y: number) =>
      a.mouse.move(rect.x + x, rect.y + y, { steps: 5 });
    await button(a, "사각형 추가").click();
    await a.locator("canvas").click({ position: { x: 400, y: 300 } });
    await b.locator(".save.saved").waitFor();
    expect(await button(b, "실행 취소").isDisabled()).toBe(true);
    await button(a, "선택").click();
    await button(b, "확대").click();
    await move(425, 325);
    const cursor = b.locator(".peer-cursor");
    await cursor.waitFor();
    expect(await cursor.textContent()).toMatch(/게스트/);
    await expect
      .poll(async () => Math.round((await cursor.boundingBox())!.x - rect.x))
      .toBe(350);
    await expect
      .poll(async () => Math.round((await cursor.boundingBox())!.y - rect.y))
      .toBe(284);
    await button(b, "원점으로").click();
    await move(400, 300);
    await a.mouse.down();
    await move(460, 355);
    await b.locator(".peer-selection").waitFor();
    await button(b, "사각형 1").click();
    await button(b, "초록").click();
    const assertState = async (p: Page, x: number, color: string) => {
      await p
        .locator(".metrics")
        .getByText("X " + x, { exact: true })
        .waitFor();
      await expect
        .poll(() => button(p, color).getAttribute("aria-pressed"))
        .toBe("true");
    };
    await assertState(a, 400, "초록");
    await a.mouse.up();
    for (const p of [a, b]) await assertState(p, 460, "초록");
    await a.keyboard.press("Control+z");
    for (const p of [a, b]) await assertState(p, 400, "초록");
    await button(a, "다시 실행").click();
    for (const p of [a, b]) await assertState(p, 460, "초록");
    await button(b, "실행 취소").click();
    for (const p of [a, b]) await assertState(p, 460, "보라");
    await move(460, 355);
    await a.mouse.down();
    await move(600, 400);
    await button(b, "삭제").click();
    await a.getByText("빈 보드").waitFor();
    await a.mouse.up();
    for (const p of [a, b]) {
      await p.locator(".save.saved").waitFor();
      expect(await p.locator(".layers button[data-row]").count()).toBe(0);
    }
    await b.close();
    await a.getByLabel("참여자 1명").waitFor();
    expect(await a.locator(".peer-cursor").count()).toBe(0);
  } finally {
    await browser.close();
  }
}, 45000);
