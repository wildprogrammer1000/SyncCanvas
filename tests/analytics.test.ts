import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { readFileSync } from "node:fs";

test("GA4: 공개 페이지 동의, 철회, 민감한 경로 및 로컬 제외", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const base = "http://127.0.0.1:3100";
  const origin = "https://synccanvas.seungjuh.com";
  const csp = readFileSync("deploy/nginx.conf", "utf8").match(
    /Content-Security-Policy "([^"]+)"/,
  )![1]!;
  try {
    const page = await browser.newPage({
      viewport: { width: 375, height: 800 },
    });
    page.setDefaultTimeout(5000);
    const tags: string[] = [];
    // Serve the local build under the production origin, without contacting GA or production.
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin) {
        const response = await route.fetch({
          url: base + url.pathname + url.search,
        });
        return route.fulfill({
          response,
          headers: { ...response.headers(), "content-security-policy": csp },
        });
      }
      if (url.origin === base) return route.continue();
      if (url.hostname === "www.googletagmanager.com") {
        tags.push(url.href);
        return route.fulfill({
          contentType: "application/javascript",
          body: "",
        });
      }
      return route.abort();
    });
    const visit = async (path: string) => {
      await page.goto(path, { waitUntil: "networkidle" });
    };
    const settings = page.getByRole("button", { name: /분석 쿠키 설정/ });
    const reject = page.getByRole("button", { name: "거부", exact: true });
    await visit(origin);
    await reject.waitFor();
    expect(tags).toHaveLength(0);
    await reject.click();
    await visit(origin + "/features");
    expect(tags).toHaveLength(0);
    await settings.click();
    await page.getByRole("button", { name: "허용", exact: true }).click();
    await expect.poll(() => tags.length).toBe(1);
    await page.goto(origin + "/docs#api", {
      referer: "https://search.naver.com/search.naver?query=private",
      waitUntil: "networkidle",
    });
    expect(tags).toHaveLength(2);
    const commands = await page.evaluate(() =>
      (window as Window & { dataLayer: IArguments[] }).dataLayer.map((args) =>
        Array.from(args),
      ),
    );
    const config = commands.find((args) => args[0] === "config")!;
    expect(commands[1]).toEqual(["set", config[2]]);
    expect(commands[2]?.[0]).toBe("js");
    expect(config).toEqual([
      "config",
      new URL(tags[1]!).searchParams.get("id"),
      expect.objectContaining({
        page_location: origin + "/docs",
        page_referrer: "https://search.naver.com/",
        cookie_domain: "none",
        cookie_prefix: "synccanvas",
        allow_google_signals: false,
      }),
    ]);
    for (const path of [
      "/?join=1#share=test-token",
      "/?board=private",
      "/?demo=1",
      "/pricing?space=private",
      "/login",
      "/register",
      "/checkout",
      "/guide#invite=private",
    ]) {
      await visit(origin + path);
      expect(tags).toHaveLength(2);
    }
    await visit(origin + "/guide");
    expect(tags).toHaveLength(3);
    await page.evaluate(() => {
      document.cookie = "synccanvas_ga=example; Path=/; Secure";
    });
    await settings.click();
    await reject.click();
    await page.getByRole("button", { name: /설정 · 거부/ }).waitFor();
    expect(await page.evaluate(() => document.cookie)).not.toContain(
      "synccanvas_ga",
    );
    await visit(origin + "/pricing");
    await visit(base);
    expect(tags).toHaveLength(3);
    expect(await settings.count()).toBe(0);
  } finally {
    await browser.close();
  }
}, 35000);
