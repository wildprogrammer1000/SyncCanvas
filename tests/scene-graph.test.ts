import { test, expect } from "vitest";
import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("프레임 생성·드롭·클리핑·계층 편집·자동 배치와 재접속", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(5000);
    const url = "http://127.0.0.1:3100/?board=test-" + crypto.randomUUID();
    const button = (name: string) =>
      p.getByRole("button", { name, exact: true });
    const layers = p.locator(".layers [data-row]");
    const key = (name: string) => p.keyboard.press(name);
    const canvas = p.locator("canvas");
    const click = (x: number, y: number) =>
      canvas.click({ position: { x, y } });
    const enter = async () => {
      await p.goto(url);
      await button("편집자로 시작").click();
      await p.getByText("실시간 연결됨").waitFor();
    };
    await enter();
    const box = (await canvas.boundingBox())!;
    async function drag(x: number, y: number, u: number, v: number) {
      await p.mouse.move(box.x + x, box.y + y);
      await p.mouse.down();
      await p.mouse.move(box.x + u, box.y + v, { steps: 6 });
      await p.mouse.up();
    }
    await key("f");
    await drag(120, 150, 520, 500);
    expect(await p.getByLabel("너비", { exact: true }).inputValue()).toBe(
      "400",
    );
    await p.getByLabel("화면 규격").selectOption("390x844");
    expect(await p.getByLabel("높이", { exact: true }).inputValue()).toBe(
      "844",
    );
    await key("Control+z");
    await button("사각형 추가").click();
    await click(230, 260);
    await click(660, 260);
    await button("선택").click();
    await drag(660, 260, 480, 260);
    await expect.poll(() => layers.first().innerText()).toContain("프레임");
    await p.getByLabel("가로 제약").selectOption("end");
    await layers.first().click();
    await button("내보내기").click();
    await p.getByLabel("내보낼 범위").selectOption("selected");
    const file = p.waitForEvent("download");
    await button("SVG 저장").click();
    expect((await readFile(await (await file).path())).toString()).toContain(
      'clip-path="url(#frame-0)"',
    );
    await button("접기").click();
    expect(await layers.count()).toBe(1);
    await button("펼치기").click();
    await layers.nth(1).click();
    await layers.nth(2).click({ modifiers: ["Shift"] });
    await key("Control+g");
    await expect.poll(() => layers.count()).toBe(4);
    await key("Escape");
    await click(230, 260);
    await button("프레임 해제").waitFor();
    await canvas.dblclick({ position: { x: 230, y: 260 } });
    await button("그룹 해제").waitFor();
    await canvas.click({
      position: { x: 230, y: 260 },
      modifiers: ["Control"],
    });
    await p.getByText("사각형", { exact: true }).waitFor();
    await key("Shift+Enter");
    await key("Enter");
    await p.getByText("사각형", { exact: true }).waitFor();
    await key("Shift+Enter");
    await button("그룹 해제").waitFor();
    await layers.nth(1).dblclick();
    const rename = p.getByLabel("레이어 이름 변경");
    await rename.fill("카드 목록");
    await rename.press("Enter");
    await button("카드 목록").click();
    await key("Shift+a");
    await p.getByLabel("자동 배치").selectOption("grid");
    await p.getByLabel("열 개수").fill("1");
    await key("Enter");
    await p.locator(".save.saved").waitFor();
    await p.reload();
    await button("편집자로 시작").click();
    await p.getByText("실시간 연결됨").waitFor();
    await button("카드 목록").click();
    expect(await p.getByLabel("자동 배치").inputValue()).toBe("grid");
    expect(await p.getByLabel("열 개수").inputValue()).toBe("1");
    await p.getByRole("button", { name: "잠금", exact: true }).first().click();
    await key("Delete");
    expect(await layers.count()).toBe(4);
    await button("잠금 해제").click();
    await p
      .getByRole("button", { name: "숨기기", exact: true })
      .first()
      .click();
    await button("표시").click();
    await layers.last().dragTo(layers.first());
    await expect.poll(() => p.getByLabel("가로 제약").count()).toBe(1);
    await key("Control+z");
    await layers.last().click();
    await p.getByLabel("가로 크기").waitFor();
  } finally {
    await browser.close();
  }
}, 40000);
