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
        .poll(() => p.locator(".layers button[data-row]").count(), {
          timeout: 8000,
        })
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
    await add(a, 210, "텍스트 추가");
    await a.getByLabel("텍스트 입력").fill("오프라인 초안");
    await a.getByLabel("텍스트 입력").press("Enter");
    await a.getByLabel("폰트", { exact: true }).selectOption("code");
    await a.waitForFunction(
      async () => !!(await caches.match("/fonts/RobotoMono-v1.woff2")),
    );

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
    await a.locator("canvas").dblclick({ position: { x: 227, y: 261 } });
    await a.getByLabel("텍스트 입력").fill("오프라인 수정");
    await a.getByLabel("텍스트 입력").press("Enter");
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
    await button(a, "오프라인 수정").click();
    await a.waitForFunction(() =>
      Array.from(document.fonts).some(
        (f) => f.family === "Roboto Mono" && f.status === "loaded",
      ),
    );
    await add(b, 570);
    await layers(b, 2);
    await a.context().setOffline(false);
    await layers(a, 3);
    await layers(b, 3);
    await button(b, "오프라인 수정").waitFor();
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
    await button(a, "오프라인 초안").click();
    expect(await a.getByLabel("폰트", { exact: true }).inputValue()).toBe(
      "code",
    );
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

test("최종 인수: 아이디 초대 → 권한 전환 → 공동 편집 → 오프라인 병합 → 출력 → 회수", async () => {
  const owner = await account(),
    guest = await account();
  const workspace = "/workspaces/" + (await owner.me()).spaces[0]!.id;
  await owner.call(workspace + "/demo-checkout", "POST", {
    plan: "team",
    annual: false,
  });
  const { id } = await owner.call(workspace + "/boards", "POST", {
    name: "SyncCanvas · 협업 시연",
  });
  const board = "/boards/" + id,
    share = board + "/sharing",
    username = guest.username;
  const { token } = await owner.call(share, "PATCH", {
    type: "enabled",
    value: true,
  });
  await guest.call(board, "GET", undefined, 404);
  await owner.call(share, "PATCH", { type: "invite", username });
  const evidence = process.env.P8_EVIDENCE;
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const size = { width: 1360, height: 800 };
    const a = await browser.newPage({ viewport: size }),
      b = await browser.newPage({
        viewport: size,
        recordVideo: evidence ? { dir: evidence, size } : undefined,
      });
    const caption = async (label: string) => {
      if (!evidence) return;
      await b.evaluate((text) => {
        const el =
          document.getElementById("step") || document.createElement("div");
        el.id = "step";
        el.style.cssText =
          "position:fixed;top:155px;left:50%;transform:translateX(-50%);padding:12px 22px;border-radius:10px;color:white;background:#25224a;font:600 19px system-ui;z-index:9999;pointer-events:none";
        el.textContent = text;
        document.body.append(el);
      }, label);
      await b.waitForTimeout(1800);
    };
    const button = (p: Page, name: string) =>
      p.getByRole("button", { name, exact: true });
    const layers = async (p: Page, n: number) =>
      expect
        .poll(() => p.locator(".layers button[data-row]").count(), {
          timeout: 9000,
        })
        .toBe(n);
    const add = async (p: Page, name: string, x: number) => {
      await button(p, name + " 추가").click();
      await p.locator("canvas").click({ position: { x, y: 290 } });
    };
    for (const p of [a, b]) {
      p.setDefaultTimeout(10000);
      await p.addInitScript(
        (t) => sessionStorage.setItem("sync.session", t),
        p === a ? owner.token : guest.token,
      );
      await p.goto(
        "http://127.0.0.1:3100/" +
          (p === a ? "?board=" + id : "?join=1#share=" + token),
      );
      await p.getByText("실시간 연결됨").waitFor();
    }
    await add(a, "사각형", 330);
    await layers(b, 1);
    expect(await button(b, "원 추가").isDisabled()).toBe(true);
    await caption(
      "01   아이디로 초대받은 열람자 · 소유자의 편집을 실시간으로 확인",
    );
    await owner.call(share, "PATCH", {
      type: "permission",
      username,
      role: "EDITOR",
    });
    await expect
      .poll(() => button(b, "원 추가").isEnabled(), { timeout: 8000 })
      .toBe(true);
    await b.getByText("실시간 연결됨").waitFor();
    await add(b, "원", 520);
    await layers(a, 2);
    await b.getByText("저장 완료").waitFor();
    await caption("02   편집 권한 부여 · 두 브라우저에서 같은 보드 편집");
    await b.context().setOffline(true);
    await b.getByText("오프라인 편집 가능").waitFor();
    await add(b, "사각형", 710);
    await b.getByText(/미전송 변경 있음/).waitFor();
    await add(a, "원", 900);
    await layers(a, 3);
    await layers(b, 3);
    await caption("03   연결 중단 · 각 브라우저에서 서로 다른 도형 추가");
    await b.context().setOffline(false);
    await layers(a, 4);
    await layers(b, 4);
    await b.getByText("저장 완료").waitFor();
    await caption("04   재연결 · 양쪽 변경을 병합하고 서버 저장 확인");
    await button(b, "내보내기").click();
    await caption("05   병합된 보드를 PNG로 내보내기");
    const file = b.waitForEvent("download");
    await button(b, "PNG 저장").click();
    const bytes = await (
      await import("node:fs/promises")
    ).readFile(await (await file).path());
    expect(bytes.toString("ascii", 1, 4)).toBe("PNG");
    await owner.call(share, "PATCH", { type: "remove", username });
    await guest.call(board, "GET", undefined, 404);
    await b.locator("canvas").waitFor({ state: "detached" });
    await caption("06   초대 취소 · 공유 보드 접근 종료");
    await b.context().close();
    if (evidence) await b.video()!.saveAs(evidence + "/acceptance.webm");
  } finally {
    await browser.close();
  }
}, 55000);

test("버전 한도에서 자동 백업이 불가능하면 복원도 취소하고 관리자만 기록을 삭제한다", async () => {
  const owner = await account(),
    other = await account();
  const space = (await owner.me()).spaces[0]!;
  const { id } = await owner.call(
    "/workspaces/" + space.id + "/boards",
    "POST",
    { name: "버전 한도" },
  );
  const path = "/boards/" + id + "/versions";
  const data = { generation: 0, name: "기록" };
  const first = await owner.call(path, "POST", data);
  for (let i = 1; i < 29; i++) await owner.call(path, "POST", data);
  const results = await Promise.all(
    [1, 2].map(() =>
      fetch(base + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + owner.token,
        },
        body: JSON.stringify(data),
      }),
    ),
  );
  expect(results.map((r) => r.status).sort()).toEqual([201, 413]);
  const item = path + "/" + first.id;
  await owner.call(item + "/restore", "POST", { generation: 0 }, 413);
  expect((await owner.call("/boards/" + id)).generation).toBe(0);
  await other.call(item, "DELETE", undefined, 404);
  await owner.call(item, "DELETE");
  await owner.call(path, "POST", data);
  expect(await owner.call(path)).toHaveLength(30);
}, 20000);
