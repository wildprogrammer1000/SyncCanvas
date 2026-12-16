import { test, expect } from "vitest";
import { chromium, type Page } from "@playwright/test";
import type { Account } from "../apps/web/src/app/api";

const base = "http://127.0.0.1:4100";
async function account() {
  const username = "ver_" + crypto.randomUUID().slice(0, 8);
  const { token } = await (
    await fetch(base + "/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password: crypto.randomUUID() }),
    })
  ).json();
  async function call(
    path: string,
    method = "GET",
    body?: unknown,
    status = method === "POST" ? 201 : 200,
  ) {
    const r = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    expect(r.status, method + " " + path + " " + data.message).toBe(status);
    return data;
  }
  const me = (): Promise<Account> => call("/me");
  return { username, token, call, me };
}
test("오프라인 재시작, 동시 편집 수렴, 버전 미리보기와 복원 취소", async () => {
  const owner = await account();
  const space = (await owner.me()).spaces[0]!;
  const { id } = await owner.call(
    "/workspaces/" + space.id + "/boards",
    "POST",
    { name: "복구 검증" },
  );
  const path = "/boards/" + id;
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const context = await browser.newContext();
    let a = await context.newPage();
    const b = await browser.newPage();
    const layers = async (p: Page, n: number) => {
      await expect
        .poll(() => p.locator(".layers button").count(), { timeout: 8000 })
        .toBe(n);
    };
    const button = (p: Page, name: string) =>
      p.getByRole("button", { name, exact: true });
    const add = async (p: Page, x: number, tool = "사각형 추가") => {
      await button(p, tool).click();
      await p.locator("canvas").click({ position: { x, y: 250 } });
    };
    for (const p of [a, b]) {
      p.setDefaultTimeout(8500);
      p.on("pageerror", (e) =>
        console.log("page error", e.message.slice(0, 180)),
      );
      await p.addInitScript(
        (t) => sessionStorage.setItem("sync.session", t),
        owner.token,
      );
      await p.goto("http://127.0.0.1:3100/?board=" + id);
      await p.getByText("실시간 연결됨").waitFor();
    }
    await add(a, 210);
    await layers(b, 1);
    await button(a, "버전 기록").click();
    await a.getByLabel("버전 이름").fill("초안");
    await button(a, "버전 저장").click();
    await a.getByAltText("버전 미리보기").waitFor();
    await button(a, "닫기").click();
    await a.waitForFunction(
      async () =>
        !!navigator.serviceWorker.controller &&
        !!(await caches.match("/board-offline.html")),
    );
    await a.context().setOffline(true);
    await a.getByText("오프라인 편집 가능").waitFor();
    expect(await a.locator('header [role="status"]').innerText()).toContain(
      "오프라인",
    );
    expect(await a.locator(".notice").getAttribute("aria-live")).toBe("polite");
    await add(a, 360, "원 추가");
    await layers(a, 2);
    await a.getByText(/미전송 변경 있음/).waitFor();
    await a.close();
    a = await context.newPage();
    a.setDefaultTimeout(8500);
    await a.addInitScript(
      (t) => sessionStorage.setItem("sync.session", t),
      owner.token,
    );
    await a.goto("http://127.0.0.1:3100/?board=" + id, {
      waitUntil: "domcontentloaded",
    });
    await a.getByText(/미전송 변경 있음/).waitFor();
    await layers(a, 2);
    await add(b, 570);
    await layers(b, 2);
    await a.context().setOffline(false);
    await layers(a, 3);
    await layers(b, 3);
    await a.getByText("저장 완료").waitFor();
    expect(await a.locator('header [role="status"]').innerText()).toContain(
      "실시간 연결됨",
    );
    expect(await a.locator(".layers").innerText()).toEqual(
      await b.locator(".layers").innerText(),
    );
    await button(a, "버전 기록").click();
    await button(a, "이 버전으로 복원").click();
    await button(a, "복원 확정").click();
    await layers(b, 1);
    await layers(a, 1);
    const [backup, first] = await owner.call(path + "/versions");
    expect(backup.automatic).toBe(true);
    await owner.call(
      path + "/versions/" + first.id + "/restore",
      "POST",
      { generation: 0 },
      409,
    );
    await owner.call(path + "/versions/" + backup.id + "/restore", "POST", {
      generation: 1,
    });
    await layers(a, 3);
    await layers(b, 3);
    expect((await owner.call(path)).generation).toBe(2);
    await a.getByText("실시간 연결됨").waitFor();
    await context.setOffline(true);
    await a.getByText("오프라인 편집 가능").waitFor();
    await add(a, 690);
    await layers(a, 4);
    await owner.call(path + "/versions/" + first.id + "/restore", "POST", {
      generation: 2,
    });
    await layers(b, 1);
    await context.setOffline(false);
    await a.getByText("보드를 열 수 없습니다").waitFor();
    await button(a, "다시 열기").click();
    await layers(a, 1);
    await layers(b, 1);
  } finally {
    await browser.close();
  }
}, 60000);
test("공유 편집 권한 회수 후 오프라인 초안은 업로드되지 않는다", async () => {
  const owner = await account(),
    guest = await account();
  const space = (await owner.me()).spaces[0]!,
    ws = "/workspaces/" + space.id;
  await owner.call(ws + "/demo-checkout", "POST", {
    plan: "team",
    annual: false,
  });
  const { id } = await owner.call(ws + "/boards", "POST", {
    name: "권한 회수",
  });
  const path = "/boards/" + id;
  const invite = await owner.call(path + "/invites", "POST", {
    role: "EDITOR",
    minutes: 60,
  });
  await guest.call("/accept", "POST", { token: invite.token });
  await guest.call(path + "/versions", "GET", undefined, 403);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage();
    p.setDefaultTimeout(10000);
    await p.addInitScript(
      (t) => sessionStorage.setItem("sync.session", t),
      guest.token,
    );
    await p.goto("http://127.0.0.1:3100/?board=" + id);
    await p.getByText("실시간 연결됨").waitFor();
    await p.context().setOffline(true);
    await p.getByText("오프라인 편집 가능").waitFor();
    await p.getByLabel("사각형 추가", { exact: true }).click();
    await p.locator("canvas").click({ position: { x: 350, y: 260 } });
    await p.getByText(/미전송 변경 있음/).waitFor();
    await owner.call(path + "/invites/" + invite.id, "DELETE");
    await p.context().setOffline(false);
    await p.getByText("보드를 열 수 없습니다").waitFor();
    const snapshot = await owner.call(path + "/versions", "POST", {
      generation: 0,
      name: "검증",
    });
    expect((await owner.call(path + "/versions/" + snapshot.id)).state).toBe(
      "AAA=",
    );
  } finally {
    await browser.close();
  }
}, 30000);
