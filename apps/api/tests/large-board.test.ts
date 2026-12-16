import { chromium } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import * as Y from "yjs";
import { test, expect } from "vitest";
import { objectStore } from "../../web/src/app/objects";

test("1만 객체 실제 보드에서 가상 레이어 양 끝을 탐색하고 이동 후 저장", async () => {
  config({ path: "apps/api/.env", quiet: true });
  const db = new PrismaClient();
  const doc = new Y.Doc();
  const id = "test-" + crypto.randomUUID();
  objectStore(doc, () => {}).add(
    Array.from({ length: 10000 }, (_, i) => ({
      id: String(i),
      order: i,
      x: (i % 50) * 40 + 20,
      y: Math.floor(i / 50) * 30 + 15,
      type: (["circle", "rect", "line", "rect", "rect"] as const)[i % 5]!,
      angle: i % 7 === 0 ? 0.32 : 0,
      w: 18,
      h: i % 5 === 2 ? 4 : 12,
      text: "",
      color: ["#6455e9", "#0da88d", "#287adc"][i % 3]!,
    })),
  );
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await db.board.create({
      data: { id, state: Buffer.from(Y.encodeStateAsUpdate(doc)) },
    });
    const p = await browser.newPage({
      viewport: { width: 1260, height: 668 },
      deviceScaleFactor: 1,
    });
    p.setDefaultTimeout(15000);
    await p.goto("http://127.0.0.1:3100/?board=" + id);
    const button = (name: string) =>
      p.getByRole("button", { name, exact: true });
    await button("편집자로 시작").click();
    await p.getByText("실시간 연결됨").waitFor();
    await p.getByText("10000", { exact: true }).waitFor();
    const canvas = p.locator("canvas");
    const rect = (await canvas.boundingBox())!;
    const layerCount = await p.locator(".layers button").count();
    expect(layerCount).toBeLessThan(40);
    expect(layerCount).toBeGreaterThan(1);
    await button("화면 이동").click();
    if (process.env.P7_EVIDENCE) {
      // Browser-generated Playwright pointer events, timestamp to the end of
      // the mounted editor's synchronous pointermove handler (listener added last).
      await canvas.evaluate((el) => {
        const data: number[] = [];
        Object.assign(el, { data });
        el.addEventListener("pointermove", (e) => {
          if ((e as PointerEvent).buttons === 1)
            data.push(performance.now() - e.timeStamp);
        });
      });
      await p.mouse.move(rect.x + 890, rect.y + 280);
      await p.mouse.down();
      for (let i = 0; i < 2; i++) {
        await p.mouse.move(rect.x + 90, rect.y + 280, { steps: 50 });
        await p.mouse.move(rect.x + 890, rect.y + 280, { steps: 50 });
      }
      await p.mouse.up();
      const samples = await canvas.evaluate(
        (el) => (el as HTMLElement & { data: number[] }).data,
      );
      const p95 = [...samples].sort((a, b) => a - b)[
        Math.ceil(samples.length * 0.95) - 1
      ];
      expect(samples.length).toBeGreaterThan(100);
      await writeFile(
        join(process.env.P7_EVIDENCE, "editor.json"),
        JSON.stringify(
          {
            chrome: browser.version(),
            canvas: [rect.width, rect.height],
            layerCount,
            p95,
            samples,
          },
          null,
          2,
        ) + "\n",
      );
    }
    await button("선택").click();
    const focus = () => p.locator(".layers button:focus");
    await p.keyboard.press("l");
    expect(await focus().innerText()).toBe("사각형 10000");
    await p.keyboard.press("End");
    await expect.poll(() => focus().innerText()).toBe("원 1");
    await p.keyboard.press("Home");
    await expect.poll(() => focus().innerText()).toBe("사각형 10000");
    await p.keyboard.press("Enter");
    await p.getByText("X 1980", { exact: true }).waitFor();
    await p.keyboard.press("Shift+ArrowLeft");
    await p.getByText("X 1970", { exact: true }).waitFor();
    await p.locator(".save.saved").waitFor();
    const saved = await db.board.findUniqueOrThrow({
      where: { id },
      select: { state: true },
    });
    const copy = new Y.Doc();
    Y.applyUpdate(copy, saved.state);
    expect(copy.getMap<Y.Map<number>>("objects").get("9999")?.get("x")).toBe(
      1970,
    );
    copy.destroy();
  } finally {
    doc.destroy();
    await browser.close();
    await db.board.deleteMany({ where: { id, workspaceId: null } });
    await db.$disconnect();
  }
}, 60000);
