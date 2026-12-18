import { chromium, type Page } from "@playwright/test";
import { test, expect } from "vitest";

const home = "http://127.0.0.1:3100",
  base = "http://127.0.0.1:4100";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const username = () => crypto.randomUUID().replaceAll("-", "").slice(0, 20);
const password = crypto.randomUUID();
async function register(p: Page, addr: string) {
  await p.goto(home);
  await p.getByRole("link", { name: "회원가입", exact: true }).click();
  await p.waitForURL(home + "/register");
  await p.getByLabel("아이디").fill(addr);
  await button(p, "중복 확인").click();
  await p.getByText("사용 가능한 아이디입니다.").waitFor();
  await p.getByLabel("비밀번호", { exact: true }).fill(password);
  const confirm = p.getByLabel("비밀번호 확인");
  await confirm.fill(password + "x");
  await p.getByText("비밀번호가 일치하지 않습니다.").waitFor();
  expect(await button(p, "계정 만들기").isDisabled()).toBe(true);
  await confirm.fill(password);
  await button(p, "계정 만들기").click();
  await button(p, "새 보드").waitFor();
}
async function call(page: Page, path: string, method = "GET", data?: unknown) {
  const token = await page.evaluate(() =>
    sessionStorage.getItem("sync.session"),
  );
  return page.request.fetch(base + path, {
    method,
    data,
    headers: { Authorization: "Bearer " + token },
  });
}

test("세 계정: 폴더·보드 격리, 초대 권한, 회수와 재진입, 보관과 복원", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const owner = await browser.newPage(),
      editor = await browser.newPage(),
      viewer = await browser.newPage();
    for (const p of [owner, editor, viewer]) p.setDefaultTimeout(8000);
    const addr = username(),
      editorId = username(),
      viewerId = username();
    await Promise.all([
      register(owner, addr),
      register(editor, editorId),
      register(viewer, viewerId),
    ]);
    const space = (await (await call(owner, "/me")).json()).spaces[0].id;
    expect(
      (
        await call(viewer, "/workspaces/" + space + "/boards", "POST", {
          name: "no",
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await call(owner, "/workspaces/" + space + "/demo-checkout", "POST", {
          plan: "team",
          annual: false,
        })
      ).ok(),
    ).toBe(true);
    await button(owner, "새 폴더").click();
    await owner.getByLabel("이름").fill("디자인");
    await button(owner, "만들기").click();
    await owner.getByRole("heading", { name: "디자인" }).waitFor();
    await button(owner, "새 보드").click();
    await owner.getByLabel("이름").fill("화면 흐름");
    await button(owner, "만들기").click();
    await owner.getByText("실시간 연결됨").waitFor();
    const boardUrl = owner.url(),
      id = new URL(boardUrl).searchParams.get("board"),
      path = "/boards/" + id;
    expect((await call(viewer, path)).status()).toBe(404);
    await button(owner, "공유").click();
    const toggle = owner.getByRole("switch", { name: "공유 링크 활성화" });
    await toggle.click();
    const address = owner.getByLabel("공유 링크 주소");
    const link = await address.inputValue();
    const anonymous = await browser.newPage();
    anonymous.setDefaultTimeout(8000);
    await anonymous.goto(link);
    await anonymous.getByText(/초대받은 아이디로/).waitFor();
    await viewer.goto(link);
    await viewer.getByText("보드를 열 수 없습니다").waitFor();
    async function invite(p: Page, user: string, edit = false) {
      await owner.getByLabel("초대할 아이디").fill(user);
      await button(owner, "초대").click();
      const level = owner.getByLabel(user + " 접근 권한");
      await level.waitFor();
      if (edit) {
        await level.selectOption("EDITOR");
        await expect.poll(() => level.inputValue()).toBe("EDITOR");
      }
      if (p.url() === link) await p.reload();
      else await p.goto(link);
      await p.getByText("실시간 연결됨").waitFor();
    }
    await invite(editor, editorId, true);
    await invite(viewer, viewerId);
    expect(
      (
        await call(editor, path + "/sharing", "PATCH", {
          type: "public",
          value: true,
        })
      ).status(),
    ).toBe(404);
    expect(await button(viewer, "원 추가").isDisabled()).toBe(true);
    expect(
      (
        await call(editor, path + "/invites", "POST", {
          role: "EDITOR",
          minutes: 60,
        })
      ).status(),
    ).toBe(404);
    expect((await call(viewer, path, "PATCH", { name: "no" })).status()).toBe(
      404,
    );
    const list = await (await call(viewer, "/me")).json();
    expect(list.shared.map((b: { id: string }) => b.id)).toEqual([id]);
    expect(JSON.stringify(list)).not.toContain(space);
    await button(editor, "원 추가").click();
    await editor.locator("canvas").click({ position: { x: 320, y: 240 } });
    await button(viewer, "원 1").waitFor();
    await button(owner, editorId + " 초대 취소").click();
    await editor.getByText("보드를 열 수 없습니다").waitFor();
    await editor.goto(boardUrl);
    await editor.getByText("보드를 열 수 없습니다").waitFor();
    await editor.goto(link);
    await editor.getByText("보드를 열 수 없습니다").waitFor();
    expect((await call(editor, path)).status()).toBe(404);
    await button(owner, "모든 사람").click();
    await expect
      .poll(() => button(owner, "모든 사람").getAttribute("aria-pressed"))
      .toBe("true");
    await anonymous.reload();
    await anonymous.getByText("실시간 연결됨").waitFor();
    expect(await button(anonymous, "원 추가").isDisabled()).toBe(true);
    await owner.getByLabel("기본 접근 권한").selectOption("EDITOR");
    await expect
      .poll(() => button(anonymous, "원 추가").isEnabled())
      .toBe(true);
    await button(anonymous, "사각형 추가").click();
    await anonymous.locator("canvas").click({ position: { x: 560, y: 320 } });
    await owner.locator(".layers").getByText("사각형 2").waitFor();
    await button(owner, "링크 재발급").click();
    await button(owner, "재발급 확정").click();
    await expect.poll(() => address.inputValue()).not.toBe(link);
    const renewed = await address.inputValue();
    await anonymous.getByText("사용할 수 없는 공유 링크입니다.").waitFor();
    await anonymous.goto(renewed);
    await anonymous.getByText("실시간 연결됨").waitFor();
    await toggle.click();
    await anonymous.getByText("보드를 열 수 없습니다").waitFor();
    await anonymous.getByText("사용할 수 없는 공유 링크입니다.").waitFor();
    expect((await call(viewer, path)).status()).toBe(404);
    await toggle.click();
    expect(await address.inputValue()).not.toBe(renewed);
    await owner.getByLabel("기본 접근 권한").selectOption("VIEWER");
    await button(owner, "초대받은 사용자").click();
    await owner.getByLabel(viewerId + " 접근 권한").waitFor();
    await viewer.goto(await address.inputValue());
    await viewer.getByText("실시간 연결됨").waitFor();
    await button(owner, "닫기").click();
    await button(owner, "보드 목록").click();
    await button(owner, "화면 흐름 관리").click();
    await owner.getByLabel("이름").fill("수정됨");
    await button(owner, "저장").click();
    await button(owner, "수정됨 관리").click();
    await button(owner, "보관").click();
    await viewer.getByText("보드를 열 수 없습니다").waitFor();
    await button(owner, "보관함").click();
    await button(owner, "수정됨 관리").click();
    await button(owner, "복원").click();
    await button(owner, "디자인").click();
    await button(owner, "수정됨 관리").waitFor();
    const copies = () =>
      owner.evaluate(
        async (user) =>
          (await indexedDB.databases()).filter((d) =>
            d.name?.startsWith("sync:" + user + ":"),
          ).length,
        addr,
      );
    expect(await copies()).toBeGreaterThan(0);
    await owner.evaluate(() =>
      localStorage.setItem(
        "sync.open:other",
        JSON.stringify({ username: "another_account" }),
      ),
    );
    await button(owner, "로그아웃").click();
    await owner.getByLabel("아이디").waitFor();
    expect(await copies()).toBe(0);
    expect(
      await owner.evaluate(() =>
        Object.keys(localStorage).filter((key) => key.startsWith("sync.open:")),
      ),
    ).toEqual(["sync.open:other"]);
    await owner.getByLabel("아이디").fill(addr);
    await owner.getByLabel("비밀번호").fill(password);
    await button(owner, "로그인").click();
    await button(owner, "수정됨").click();
    await button(owner, "원 1").waitFor();
    await viewer.reload();
    await viewer.getByText("실시간 연결됨").waitFor();
    expect((await call(viewer, path, "DELETE")).status()).toBe(404);
    await button(owner, "보드 목록").click();
    await button(owner, "수정됨 관리").click();
    await button(owner, "보드 삭제").click();
    await owner.getByRole("dialog").getByText("수정됨").waitFor();
    await button(owner, "취소").click();
    expect((await call(owner, path)).ok()).toBe(true);
    await button(owner, "보드 삭제").click();
    await button(owner, "영구 삭제").click();
    await button(owner, "수정됨 관리").waitFor({ state: "hidden" });
    await viewer.getByText("보드를 열 수 없습니다").waitFor();
    await expect.poll(copies).toBe(0);
    expect((await call(owner, path)).status()).toBe(404);
    await owner.reload();
    await button(owner, "새 보드").waitFor();
    expect(await button(owner, "수정됨 관리").count()).toBe(0);
  } finally {
    await browser.close();
  }
}, 60000);
test("아이디 대소문자 중복, 동시 가입, 입력 변경 시 재확인", async () => {
  const id = "보드A" + username().slice(0, 10);
  const post = (path: string, value: string) =>
    fetch(base + "/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: value, password }),
    });
  expect((await post("register", "test@example.com")).status).toBe(400);
  const results = await Promise.all([
    post("register", id),
    post("register", id.toLowerCase()),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage();
    await p.goto(home);
    await p.getByRole("link", { name: "회원가입", exact: true }).click();
    await p.waitForURL(home + "/register");
    const field = p.getByLabel("아이디", { exact: true });
    await field.fill(id.toUpperCase());
    await button(p, "중복 확인").click();
    await p.getByText("이미 사용 중인 아이디입니다.").waitFor();
    await field.fill(username());
    await button(p, "중복 확인").click();
    await p.getByText("사용 가능한 아이디입니다.").waitFor();
    await field.fill(id);
    expect(await button(p, "계정 만들기").isDisabled()).toBe(true);
  } finally {
    await browser.close();
  }
}, 30000);
