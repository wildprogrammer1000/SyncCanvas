import { test, expect } from "vitest";
import { chromium, type Locator } from "@playwright/test";
import { join } from "node:path";

const evidence = process.env.P7_EVIDENCE;
async function contrast(el: Locator, focus = false) {
  return el.evaluate((node, ring) => {
    function luminance(value: string) {
      const [r, g, b] = value
        .match(/\d+/g)!
        .slice(0, 3)
        .map((n) => {
          const s = Number(n) / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    }
    const css = getComputedStyle(node);
    let bg = node;
    while (
      bg.parentElement &&
      getComputedStyle(bg).backgroundColor === "rgba(0, 0, 0, 0)"
    )
      bg = bg.parentElement;
    const fg = luminance(ring ? css.outlineColor : css.color),
      back = luminance(getComputedStyle(bg).backgroundColor);
    return (Math.max(fg, back) + 0.05) / (Math.min(fg, back) + 0.05);
  }, focus);
}

test("레이어 키보드 탐색, 선택·이동·삭제·복구, 초점과 연결 안내", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const size = { width: 1320, height: 800 };
  const page = await browser.newPage({
    viewport: size,
    recordVideo: evidence ? { dir: evidence, size } : undefined,
  });
  page.setDefaultTimeout(9000);
  const key = async (k: string) => {
    if (evidence) {
      // Only the recorded demonstration has a keystroke caption.
      await page.evaluate(
        (text) => {
          let chip = document.getElementById("recording-caption");
          if (!chip) {
            chip = document.createElement("div");
            chip.id = "recording-caption";
            chip.style.cssText =
              "position:fixed;left:84px;bottom:30px;font:600 16px system-ui;color:white;background:#241d4e;padding:10px 16px;border-radius:10px;pointer-events:none;z-index:99";
            document.body.append(chip);
          }
          const viewer = document.querySelector(".viewing");
          chip.textContent = (viewer ? "열람 전용  ·  " : "편집  ·  ") + text;
        },
        k
          .replace("ArrowRight", "→")
          .replace("ArrowDown", "↓")
          .replace("ArrowUp", "↑")
          .replace("KeyL", "L")
          .replace("+", " + "),
      );
    }
    await page.keyboard.press(k);
    if (evidence) await page.waitForTimeout(820);
  };
  try {
    const id = "test-" + crypto.randomUUID(),
      url = "http://127.0.0.1:3100/?board=" + id;
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await page.goto(url);
    await button("편집자로 시작").click();
    const status = page.locator("header .status");
    await page.getByText("실시간 연결됨").waitFor();
    expect(await status.getAttribute("role")).toBe("status");
    expect(await status.getAttribute("aria-atomic")).toBe("true");
    expect(await contrast(status)).toBeGreaterThanOrEqual(4.5);
    const canvas = page.locator("canvas");
    for (const [name, x, y] of [
      ["사각형 추가", 245, 300],
      ["원 추가", 480, 350],
      ["사각형 추가", 715, 300],
    ] as const) {
      await button(name).click();
      await canvas.click({ position: { x, y } });
    }
    await button("선택").click();
    await page.locator(".save.saved").waitFor();
    expect(await contrast(page.locator(".save.saved"))).toBeGreaterThanOrEqual(
      4.5,
    );
    await key("KeyL");
    const focus = () => page.locator(".layers button:focus");
    expect(await focus().innerText()).toBe("사각형 3");
    await key("End");
    expect(await focus().innerText()).toBe("사각형 1");
    await key("Home");
    await key("ArrowDown");
    expect(await focus().innerText()).toBe("원 2");
    expect(
      await focus().evaluate((el) => getComputedStyle(el).outlineWidth),
    ).toBe("3px");
    expect(await contrast(focus(), true)).toBeGreaterThanOrEqual(3);
    await key("Enter");
    expect(await canvas.evaluate((el) => el === document.activeElement)).toBe(
      true,
    );
    expect(await contrast(button("원 2"))).toBeGreaterThanOrEqual(4.5);
    await key("ArrowRight");
    await page.getByText("X 481", { exact: true }).waitFor();
    await key("Shift+ArrowDown");
    await page.getByText("Y 360", { exact: true }).waitFor();
    await key("Delete");
    await expect
      .poll(() => page.locator(".layers button[data-row]").count())
      .toBe(2);
    await key("Control+z");
    await button("원 2").waitFor();
    await page.locator(".save.saved").waitFor();
    await page.reload();
    await button("열람자로 시작").click();
    await page.getByText("실시간 연결됨").waitFor();
    await button("선택").click();
    await key("KeyL");
    await key("ArrowDown");
    await key("Space");
    await key("ArrowRight");
    await key("Delete");
    await page.getByText("X 481", { exact: true }).waitFor();
    expect(await page.locator(".layers button[data-row]").count()).toBe(3);
  } finally {
    await page.close();
    if (evidence) await page.video()?.saveAs(join(evidence, "keyboard.webm"));
    await browser.close();
  }
}, 50000);
