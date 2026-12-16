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
  await button(p, "회원가입").click();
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
    const addr = username();
    await Promise.all([
      register(owner, addr),
      register(editor, username()),
      register(viewer, username()),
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
    async function invite(p: Page, role: string) {
      await owner.getByLabel("초대 권한").selectOption(role);
      await button(owner, "링크 발급").click();
      await owner
        .locator(".linkrow")
        .first()
        .getByText(
          role === "EDITOR" ? /편집자.*방금 발급/ : /열람자.*방금 발급/,
        )
        .waitFor();
      const url = await owner.getByLabel("초대 링크").inputValue();
      await p.goto(url);
      await button(p, "초대 수락").click();
      await p.getByText("실시간 연결됨").waitFor();
      return url;
    }
    const link = await invite(editor, "EDITOR");
    await invite(viewer, "VIEWER");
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
    await owner
      .locator(".linkrow")
      .filter({ hasText: "편집자" })
      .getByRole("button")
      .click();
    await editor.getByText("보드를 열 수 없습니다").waitFor();
    await editor.goto(boardUrl);
    await editor.getByText("보드를 열 수 없습니다").waitFor();
    await editor.goto(link);
    await button(editor, "초대 수락").click();
    await editor.getByText("초대가 만료되었거나 회수되었습니다.").waitFor();
    expect((await call(editor, path)).status()).toBe(404);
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
    await button(owner, "로그아웃").click();
    await owner.getByLabel("아이디").fill(addr);
    await owner.getByLabel("비밀번호").fill(password);
    await button(owner, "로그인").click();
    await button(owner, "수정됨").click();
    await button(owner, "원 1").waitFor();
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
    await button(p, "회원가입").click();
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
