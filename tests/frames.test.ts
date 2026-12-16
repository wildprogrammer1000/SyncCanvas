import { test, expect } from "vitest";
import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
import {
  hierarchy,
  descendants,
  rotateItems,
  withOpacity,
} from "../apps/web/src/app/frames";
import { expand } from "../apps/web/src/app/arrange";
import type { Shape } from "../apps/web/src/app/geometry";

test("중첩 프레임은 한 번만 변환하고 순환 및 삭제된 상위 프레임을 처리한다", () => {
  const root: Shape = {
    id: "a",
    type: "frame",
    order: 1,
    x: 0,
    y: 0,
    w: 20,
    h: 20,
    angle: 0,
    color: "#000000",
    text: "",
    opacity: 0.5,
  };
  const inner = { ...root, id: "b", parent: "a", x: 10 };
  const child = { ...inner, id: "c", parent: "b", type: "rect" as const };
  const list = hierarchy([child, inner, root]);
  expect(list).toEqual([root, inner, child]);
  expect(expand(list, ["c", "a"])).toEqual(["a"]);
  expect(descendants(list, ["b"])).toEqual([inner, child]);
  const parents = new Map<string, number>();
  expect(list.map((s) => withOpacity(s, parents).opacity)).toEqual([
    0.5, 0.25, 0.125,
  ]);
  const rotated = rotateItems(list, 1.53, true);
  expect(rotated[2]!.y).toBeCloseTo(10);
  expect(rotated[2]!.angle).toBeCloseTo(Math.PI / 2);
  expect(rotateItems(list, 1.53, false)[0]!.angle).toBe(1.53);
  expect(hierarchy([child])[0]!.parent).toBe("");
  expect(hierarchy([{ ...root, parent: "b" }, inner, child])).toEqual([
    { ...root, parent: "" },
    inner,
    child,
  ]);
});

test("글꼴·반경·불투명도, 프레임 복제와 해제, 회전 스냅 및 내보내기", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1320, height: 860 } });
    p.setDefaultTimeout(7500);
    const button = (name: string) =>
      p.getByRole("button", { name, exact: true });
    const canvas = p.locator("canvas");
    const click = (x: number, y: number) =>
      canvas.click({ position: { x, y } });
    const layers = p.locator(".layers button[data-row]");
    const number = async (label: string, n: number) => {
      const input = p.getByLabel(label);
      await input.fill(String(n));
      await input.press("Enter");
      await expect.poll(() => p.getByLabel(label).inputValue()).toBe(String(n));
    };
    const enter = async () => {
      await button("편집자로 시작").click();
      await p.getByText("실시간 연결됨").waitFor();
    };
    await p.goto("http://127.0.0.1:3100/?board=test-" + crypto.randomUUID());
    await enter();
    await button("사각형 추가").click();
    await click(320, 320);
    await button("선택").click();
    await click(320, 320);
    await number("불투명도 (%)", 55);
    await number("모서리 반경 (px)", 18);
    const box = (await canvas.boundingBox())!;
    const badge = p.locator(".rotation-angle");
    await p.mouse.move(box.x + 320, box.y + 254);
    await p.mouse.down();
    expect(await badge.innerText()).toBe("0°");
    await p.mouse.move(box.x + 353, box.y + 258);
    expect(await badge.innerText()).toBe("28°");
    await p.keyboard.press("Escape");
    expect(await badge.isVisible()).toBe(false);
    await p.mouse.up();
    for (const key of ["Control", "Alt"]) {
      await p.keyboard.down(key);
      await p.mouse.move(box.x + 320, box.y + 254);
      await p.mouse.down();
      await p.mouse.move(box.x + 353, box.y + 258, { steps: 4 });
      expect(await badge.innerText()).toBe("30°");
      const rect = (await badge.boundingBox())!;
      expect(rect.x + rect.width / 2).toBeCloseTo(box.x + 353, 0);
      expect(rect.y + rect.height).toBeLessThan(box.y + 258);
      await p.mouse.up();
      expect(await badge.isVisible()).toBe(false);
      await p.keyboard.up(key);
      await p.getByText("회전 30°", { exact: true }).waitFor();
      await p.keyboard.press("Control+z");
      await p.getByText("회전 0°", { exact: true }).waitFor();
    }
    await button("텍스트 추가").click();
    await click(490, 300);
    const input = p.getByLabel("텍스트 입력");
    await input.fill("Frame test");
    await input.press("Enter");
    await p.getByLabel("폰트").selectOption("myeongjo");
    await layers.last().click({ modifiers: ["Shift"] });
    await button("프레임 만들기").click();
    await expect.poll(() => layers.count()).toBe(3);
    expect(await layers.first().innerText()).toContain("프레임");
    await p.keyboard.press("Shift+ArrowRight");
    await button("복제").click();
    await expect.poll(() => layers.count()).toBe(6);
    await button("삭제").click();
    await expect.poll(() => layers.count()).toBe(3);
    await layers.first().click();
    await button("프레임 해제").click();
    await expect.poll(() => layers.count()).toBe(2);
    await p.keyboard.press("Control+z");
    await expect.poll(() => layers.count()).toBe(3);
    await layers.first().click();
    for (const format of ["SVG", "PNG"]) {
      await button("내보내기").click();
      await p.getByLabel("내보낼 범위").selectOption("selected");
      const file = p.waitForEvent("download");
      await button(format + " 저장").click();
      const data = await readFile(await (await file).path());
      if (format === "SVG") {
        const text = data.toString();
        expect(text).toContain('rx="18"');
        expect(text).toContain('opacity="0.55"');
        expect(text).toContain("Noto Serif KR");
        expect(text).toContain("Frame test");
      } else expect(data.readUInt32BE(16)).toBeGreaterThan(240);
    }
    await p.reload();
    await enter();
    await button("Frame test").click();
    expect(await p.getByLabel("폰트").inputValue()).toBe("myeongjo");
    await layers.last().click();
    await p.getByText("X 330", { exact: true }).waitFor();
    expect(await p.getByLabel("상위 프레임").inputValue()).not.toBe("");
    await p.getByLabel("상위 프레임").selectOption("");
    expect(await p.getByLabel("상위 프레임").inputValue()).toBe("");
  } finally {
    await browser.close();
  }
}, 40000);
