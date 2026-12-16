import { test, expect } from "vitest";
import { chromium } from "@playwright/test";
import { config } from "dotenv";
import Redis from "ioredis";
import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";

test("체험 링크 격리, 저장, 만료 및 재입장 차단", async () => {
  config({ path: "apps/api/.env", quiet: true });
  const store = new Redis(process.env.REDIS_URL!);
  const db = new PrismaClient();
  const browser = await chromium.launch({ channel: "chrome" });
  const key = (id: string) =>
    "sync:demo:" + createHash("sha256").update(id).digest("hex");
  const ids: string[] = [];
  const metrics = async () =>
    (await fetch("http://127.0.0.1:4100/health/metrics")).json();
  try {
    const before = await metrics();
    async function open(link?: string) {
      const page = await browser.newPage();
      page.setDefaultTimeout(9000);
      await page.goto(link || "http://127.0.0.1:3100/?demo=1");
      await page.getByText(link ? "열람자로 시작" : "편집자로 시작").click();
      if (!link) await page.getByText("데모 보드", { exact: true }).click();
      await page.getByText("실시간 연결됨").waitFor();
      if (!link) ids.push(new URL(page.url()).hash.slice(6));
      return page;
    }
    const a = await open(),
      b = await open();
    expect(ids[0]).not.toBe(ids[1]);
    const link = a.url(),
      k = key(ids[0]!);
    const ttl = await store.ttl(k);
    expect(ttl).toBeGreaterThan(7100);
    expect(ttl).toBeLessThanOrEqual(7200);
    await a.getByRole("button", { name: "원 추가", exact: true }).click();
    await a.locator("canvas").click({ position: { x: 360, y: 240 } });
    await expect
      .poll(() => store.strlen(k), { timeout: 5000 })
      .toBeGreaterThan(2);
    expect(await store.ttl(k)).toBeLessThanOrEqual(ttl);
    await a.close();
    const viewer = await open(link);
    await expect.poll(() => viewer.locator(".layers button").count()).toBe(1);
    expect(
      await viewer
        .getByRole("button", { name: "원 추가", exact: true })
        .isDisabled(),
    ).toBe(true);
    expect(await b.locator(".layers button").count()).toBe(0);
    expect(await db.board.count({ where: { id: { in: ids } } })).toBe(0);
    expect((await metrics()).saves).toBeGreaterThan(before.saves);
    await store.pexpire(k, 100);
    await viewer.getByText(/체험 기간이 끝났거나/).waitFor();
    await viewer.goto(link);
    await viewer.reload();
    await viewer.getByText("편집자로 시작").click();
    await viewer.getByText(/체험 기간이 끝났거나/).waitFor();
    expect(await store.exists(k)).toBe(0);
  } finally {
    await browser.close();
    for (const id of ids) await store.del(key(id));
    store.disconnect();
    await db.$disconnect();
  }
}, 40000);

test("만료 뒤 지연된 저장과 용량 초과는 체험 데이터를 만들지 않는다", async () => {
  config({ path: "apps/api/.env", quiet: true });
  const { createTrial, saveTrial, redis, trialKey } =
    await import("../src/demo");
  const { id } = await createTrial();
  const key = trialKey(id);
  try {
    await expect(saveTrial(id, Buffer.alloc(256 * 1024 + 1))).rejects.toThrow(
      "Demo size limit",
    );
    expect(await redis.strlen(key)).toBe(2);
    await redis.del(key);
    expect(await saveTrial(id, Buffer.from([0, 0]))).toBeNull();
    expect(await redis.exists(key)).toBe(0);
  } finally {
    await redis.del(key);
    redis.disconnect();
  }
});

test("프록시를 거친 요청에는 내부 저장 지표를 반환하지 않는다", async () => {
  const res = await fetch("http://127.0.0.1:4100/health/metrics", {
    headers: { "X-Forwarded-For": "127.0.0.1" },
  });
  expect(res.status).toBe(404);
});
