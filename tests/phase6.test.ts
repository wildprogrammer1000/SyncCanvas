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
