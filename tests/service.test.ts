import { test, expect } from "vitest";
const api = "http://127.0.0.1:4100";
test("Postgres and Redis are reachable", async () => {
  expect(await (await fetch(api + "/health")).json()).toEqual({
    database: "ok",
    redis: "PONG",
  });
});
import { chromium, type Page } from "@playwright/test";
const home = process.env.TEST_WEB_URL || "http://127.0.0.1:3100";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function enter(page: Page, url: string, role: string) {
  await page.goto(url);
  await button(page, role + "로 시작").click();
  await page.getByText("실시간 연결됨").waitFor();
}
test("로그인 → 목록 → 데모 → 공유 설정 (읽기만)", async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const page = await b.newPage();
    await page.goto(home + "/?demo=1");
    await button(page, "소유자로 시작").click();
    await button(page, "데모 보드").click();
    await button(page, "공유").click();
    await page.waitForURL(/#room=demo-[\w-]{43}$/);
    expect(await page.locator("dialog input").inputValue()).toBe(page.url());
  } finally {
    await b.close();
  }
}, 30000);
test("같은 링크의 역할, 실패와 재시도, 선택과 이동 취소, 동시 추가, 만료", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const url = home + "/?board=test-" + crypto.randomUUID();
    const a = await browser.newPage(),
      b = await browser.newPage();
    await Promise.all([enter(a, url, "편집자"), enter(b, url, "열람자")]);
    const canvas = a.locator("canvas"),
      other = b.locator("canvas");
    const count = (p: Page) => p.locator(".layers button[data-row]").count();
    const snapshot = () =>
      other.evaluate((c) => (c as HTMLCanvasElement).toDataURL());
    const before = await snapshot();
    expect(await button(b, "원 추가").isDisabled()).toBe(true);
    await other.click({ position: { x: 300, y: 200 } });
    expect(await count(b)).toBe(0);
    async function fail() {
      await button(a, "편집 규칙").click();
      await button(a, "저장 실패 체험").click();
      await canvas.click({ position: { x: 300, y: 200 } });
      await a.getByText("저장 실패 체험 ·", { exact: false }).waitFor();
      expect(await snapshot()).toBe(before);
    }
    await fail();
    await button(a, "버리기").click();
    expect(await count(a)).toBe(0);
    await fail();
    await button(a, "재시도").click();
    await expect.poll(snapshot).not.toBe(before);
    await expect.poll(() => count(b)).toBe(1);
    const replicated = await snapshot();
    await button(a, "선택").click();
    const box = (await canvas.boundingBox())!;
    async function drag(cancel: boolean) {
      await a.mouse.move(box.x + 210, box.y + 120);
      await a.mouse.down();
      await a.mouse.move(box.x + 390, box.y + 290, { steps: 4 });
      if (cancel) await a.keyboard.press("Escape");
      await a.mouse.up();
    }
    const selected = () => button(a, "원 1").getAttribute("aria-pressed");
    await drag(true);
    expect(await selected()).toBe("false");
    await drag(false);
    expect(await selected()).toBe("true");
    const grid = () => canvas.evaluate((c) => c.style.backgroundPosition);
    const origin = await grid();
    await a.keyboard.down("Space");
    await drag(true);
    expect(await grid()).toBe(origin);
    await drag(false);
    await a.keyboard.up("Space");
    expect(await grid()).not.toBe(origin);
    expect(await snapshot()).toBe(replicated);
    await button(b, "열람자").click();
    await button(b, "편집자로 시작").click();
    await b.getByText("실시간 연결됨").waitFor();
    await Promise.all([a, b].map((p) => button(p, "원 추가").click()));
    await Promise.all(
      [a, b].map((p, i) =>
        p.locator("canvas").click({ position: { x: 500 + i * 90, y: 340 } }),
      ),
    );
    await expect.poll(() => count(a)).toBe(3);
    await expect.poll(() => count(b)).toBe(3);
    await button(a, "원점으로").click();
    await expect
      .poll(
        async () =>
          (await snapshot()) ===
          (await canvas.evaluate((c) => (c as HTMLCanvasElement).toDataURL())),
      )
      .toBe(true);
    await button(a, "편집 규칙").click();
    await button(a, "권한 만료 체험").click();
    await a.keyboard.press("Escape");
    expect(await a.getByRole("dialog").isVisible()).toBe(true);
    await button(a, "로그인으로 돌아가기").click();
    await button(a, "편집자로 시작").waitFor();
  } finally {
    await browser.close();
  }
}, 45000);
