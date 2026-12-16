import { test, expect } from "vitest";
import { chromium, type Page } from "@playwright/test";
import type { Account } from "../apps/web/src/app/api";

const base = "http://127.0.0.1:4100";
async function account() {
  const username = "team_" + crypto.randomUUID().slice(0, 8);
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
test("시트 예약 경쟁, 초대 취소·거절·수락, 관리자 범위와 삭제 격리", async () => {
  const owner = await account(),
    admin = await account(),
    viewer = await account();
  const space = (await owner.me()).spaces[0]!,
    path = "/workspaces/" + space.id,
    invites = path + "/invitations";
  await owner.call(path + "/demo-checkout", "POST", {
    plan: "team",
    annual: false,
  });
  const team = async () => (await owner.me()).spaces[0]!;
  const invite = (username: string, role: string, status = 201) =>
    owner.call(invites, "POST", { username, role }, status);
  const respond = (id: string) => invites + "/" + id + "/respond";
  const adminInvite = await invite(admin.username, "ADMIN");
  await viewer.call(respond(adminInvite.id), "POST", { accept: true }, 404);
  await admin.call(respond(adminInvite.id), "POST", { accept: true });
  await invite(admin.username, "EDITOR", 409);
  await admin.call(
    path + "/members/" + space.members[0]!.id,
    "DELETE",
    undefined,
    403,
  );
  await admin.call(path, "DELETE", undefined, 403);
  await admin.call(
    invites,
    "POST",
    { username: viewer.username, role: "ADMIN" },
    403,
  );
  const candidates = await Promise.all(Array.from({ length: 5 }, account));
  const results = await Promise.all(
    candidates.map(({ username }) =>
      fetch(base + invites, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + owner.token,
        },
        body: JSON.stringify({ username, role: "EDITOR" }),
      }),
    ),
  );
  expect(results.map((r) => r.status).sort()).toEqual([
    201, 201, 201, 409, 409,
  ]);
  const full = await team();
  expect([full.used, full.reserved, full.seats]).toEqual([2, 3, 5]);
  const guest = await admin.call(invites, "POST", {
    username: viewer.username,
    role: "VIEWER",
  });
  await viewer.call(respond(guest.id), "POST", { accept: true });
  const member =
    path +
    "/members/" +
    (await team()).members.find((m) => m.username === viewer.username)!.id;
  await viewer.call(path + "/boards", "POST", { name: "no" }, 404);
  await viewer.call(
    invites,
    "POST",
    { username: candidates[0]!.username, role: "VIEWER" },
    403,
  );
  await owner.call(member, "PATCH", { role: "EDITOR" }, 409);
  const [one, two] = full.invitations;
  await owner.call(invites + "/" + one!.id, "DELETE");
  await candidates
    .find((c) => c.username === one!.username)!
    .call(respond(one!.id), "POST", { accept: true }, 404);
  await candidates
    .find((c) => c.username === two!.username)!
    .call(respond(two!.id), "POST", { accept: false });
  expect((await team()).reserved).toBe(1);
  await admin.call(member, "PATCH", { role: "EDITOR" });
  const board = await viewer.call(path + "/boards", "POST", {
    name: "공동 작업",
  });
  expect((await admin.call("/boards/" + board.id)).role).toBe("ADMIN");
  const disposable = await owner.call(path + "/boards", "POST", {
    name: "삭제 대상",
  });
  const url = "/boards/" + disposable.id;
  await viewer.call(url, "DELETE", undefined, 404); // Editor
  await owner.call(url + "/versions", "POST", {
    name: "초안",
    generation: disposable.generation,
  });
  const link = await owner.call(url + "/invites", "POST", {
    role: "VIEWER",
    minutes: 60,
  });
  await candidates[0]!.call("/accept", "POST", { token: link.token });
  await admin.call(url, "PATCH", { archived: true });
  await admin.call(url, "DELETE");
  await owner.call(url, "DELETE", undefined, 404);
  await candidates[0]!.call("/accept", "POST", { token: link.token }, 404);
  expect((await team()).boards.map((b) => b.id)).toEqual([board.id]);
  await admin.call(member, "DELETE");
  expect((await team()).used).toBe(2);
  await viewer.call("/boards/" + board.id, "GET", undefined, 404);
  await owner.call(path, "DELETE");
  await admin.call("/boards/" + board.id, "GET", undefined, 404);
  expect((await owner.me()).spaces).toHaveLength(0);
  expect((await admin.me()).spaces.some((s) => s.id === space.id)).toBe(false);
}, 30000);

test("두 계정 화면: 멤버 초대 및 권한 상속, 강등·퇴장 시 열린 보드 차단", async () => {
  const [owner, editor] = await Promise.all([account(), account()]);
  const space = (await owner.me()).spaces[0]!,
    path = "/workspaces/" + space.id;
  await owner.call(path + "/demo-checkout", "POST", {
    plan: "team",
    annual: false,
  });
  const board = await owner.call(path + "/boards", "POST", { name: "팀 기획" });
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const button = (p: Page, name: string) =>
      p.getByRole("button", { name, exact: true });
    async function launch(token: string) {
      const page = await browser.newPage();
      page.setDefaultTimeout(9000);
      await page.addInitScript(
        (t) => sessionStorage.setItem("sync.session", t),
        token,
      );
      await page.goto("http://127.0.0.1:3100");
      await button(page, "멤버 관리").waitFor();
      return page;
    }
    const [a, b] = await Promise.all([
      launch(owner.token),
      launch(editor.token),
    ]);
    await button(a, "멤버 관리").click();
    await a.getByLabel("사용자 아이디").fill(editor.username);
    await button(a, "검색").click();
    await a.getByLabel("초대 역할").selectOption("EDITOR");
    await button(a, "초대 보내기").click();
    await button(a, "초대 취소").waitFor();
    await b.evaluate(() => window.dispatchEvent(new Event("focus")));
    const mailbox = b.getByRole("button", { name: /받은 초대/ });
    await mailbox.locator(".inbox-badge").waitFor();
    expect(await mailbox.innerText()).toBe("1");
    await mailbox.click();
    await button(b, "수락").click();
    await mailbox.locator(".inbox-badge").waitFor({ state: "detached" });
    const picker = b.getByRole("combobox", { name: "워크스페이스" });
    expect(await picker.locator("option:checked").innerText()).toBe(space.name);
    await button(b, "워크스페이스 정보").click();
    const info = b.getByRole("dialog", { name: "워크스페이스 정보" });
    await info.getByText(owner.username, { exact: true }).waitFor();
    await info.getByText("편집자", { exact: true }).waitFor();
    await info.getByText("Team · 월간").waitFor();
    await b.keyboard.press("Escape");
    await button(b, "팀 기획").click();
    await b.getByText("실시간 연결됨").waitFor();
    expect(await button(b, "원 추가").isEnabled()).toBe(true);
    await button(a, "닫기").click();
    await button(a, "멤버 관리").click();
    await a.getByLabel(editor.username + " 역할").selectOption("VIEWER");
    await b.getByText("보드를 열 수 없습니다").waitFor();
    await b.goto("http://127.0.0.1:3100/?board=" + board.id);
    await b.getByText("실시간 연결됨").waitFor();
    expect(await button(b, "원 추가").isDisabled()).toBe(true);
    a.once("dialog", (d) => d.accept());
    await button(a, "제거").click();
    await b.getByText("보드를 열 수 없습니다").waitFor();
    await editor.call("/boards/" + board.id, "GET", undefined, 404);
  } finally {
    await browser.close();
  }
}, 45000);

test("요금제: 소유자만 변경 가능하고 예약 시트를 포함해 하향 한도를 검사한다", async () => {
  const [owner, admin, ...others] = await Promise.all(
    Array.from({ length: 6 }, account),
  );
  const path = "/workspaces/" + (await owner!.me()).spaces[0]!.id;
  const checkout = path + "/demo-checkout";
  const plan = { plan: "enterprise", annual: false };
  await owner!.call(checkout, "POST", { plan: "team", annual: false });
  const invite = await owner!.call(path + "/invitations", "POST", {
    username: admin!.username,
    role: "ADMIN",
  });
  await admin!.call(path + "/invitations/" + invite.id + "/respond", "POST", {
    accept: true,
  });
  await admin!.call(checkout, "POST", plan, 403);
  await owner!.call(checkout, "POST", { ...plan, card: "unexpected" }, 400);
  expect(await owner!.call(checkout, "POST", plan)).toEqual({
    ...plan,
    seats: 20,
  });
  for (const { username } of others)
    await owner!.call(path + "/invitations", "POST", {
      username,
      role: "EDITOR",
    });
  await owner!.call(checkout, "POST", { plan: "starter", annual: false }, 409);
  expect((await owner!.me()).spaces[0]).toMatchObject({
    ...plan,
    seats: 20,
    used: 2,
    reserved: 4,
  });
}, 30000);

test("연간 Team 모의 결제 후 워크스페이스 복귀 및 모바일 비회원 체험", async () => {
  const owner = await account();
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const root = "http://127.0.0.1:3100";
    const page = await browser.newPage();
    page.setDefaultTimeout(9000);
    await page.addInitScript(
      (t) => sessionStorage.setItem("sync.session", t),
      owner.token,
    );
    const orders: unknown[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/demo-checkout")) orders.push(r.postDataJSON());
    });
    await page.goto(root);
    await page.locator(".billing-link").click();
    await page.getByRole("button", { name: "시트 추가" }).click();
    await page.getByText("₩34,000", { exact: false }).first().waitFor();
    await page.getByRole("button", { name: /연간/ }).click();
    await page.getByRole("link", { name: "Team 선택" }).click();
    await page.getByText(/실제 결제나 자동 청구/).waitFor();
    await page.getByRole("button", { name: "테스트 정보 채우기" }).click();
    await page.getByText("₩326,400", { exact: true }).waitFor();
    await page.getByRole("button", { name: "시트 추가" }).click();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "₩374,400 결제하기" }).click();
    await page.getByRole("dialog", { name: "구매 성공" }).waitFor();
    expect(orders).toEqual([{ plan: "team", annual: true, seats: 7 }]);
    await page.getByText("워크스페이스로 이동").click();
    expect(await page.locator(".billing-link").innerText()).toContain("Team");
    expect((await owner.me()).spaces[0]).toMatchObject({
      seats: 7,
      plan: "team",
      annual: true,
    });
    const guest = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    guest.setDefaultTimeout(9000);
    await guest.goto(root + "/pricing");
    await guest.getByRole("link", { name: "Enterprise 선택" }).click();
    await guest.getByRole("button", { name: "테스트 정보 채우기" }).click();
    await guest.getByLabel("카드 번호").fill("1111");
    await guest.getByRole("checkbox").check();
    await guest.locator(".purchase").click();
    await guest.getByText(/예시 카드만/).waitFor();
    await guest.getByRole("button", { name: "테스트 정보 채우기" }).click();
    await guest.locator(".purchase").click();
    await guest.getByRole("dialog", { name: "구매 성공" }).waitFor();
    await guest.getByText("데모 보드 체험하기").click();
    await guest.waitForURL(root + "/?demo=1");
  } finally {
    await browser.close();
  }
}, 40000);

test("Starter: 개인 편집 1석, 열람 초대 및 기존 편집 링크 하향 적용", async () => {
  const [owner, guest] = await Promise.all([account(), account()]);
  const space = (await owner.me()).spaces[0]!;
  expect(space).toMatchObject({ plan: "starter", seats: 1, used: 1 });
  const path = "/workspaces/" + space.id,
    checkout = path + "/demo-checkout";
  const board = await owner.call(path + "/boards", "POST", { name: "개인" });
  const url = "/boards/" + board.id;
  expect((await owner.call(url)).viewerOnlySharing).toBe(true);
  await owner.call(
    url + "/invites",
    "POST",
    { role: "EDITOR", minutes: 60 },
    403,
  );
  await owner.call(
    path + "/invitations",
    "POST",
    { username: guest.username, role: "EDITOR" },
    409,
  );
  for (const [plan, seats] of [
    ["starter", 2],
    ["team", 4],
    ["team", 5.5],
    ["enterprise", 21],
  ])
    await owner.call(checkout, "POST", { plan, seats, annual: false }, 400);
  const viewer = await owner.call(url + "/invites", "POST", {
    role: "VIEWER",
    minutes: 60,
  });
  expect(
    (await guest.call("/accept", "POST", { token: viewer.token })).role,
  ).toBe("VIEWER");
  await owner.call(checkout, "POST", { plan: "team", annual: false });
  const editor = await owner.call(url + "/invites", "POST", {
    role: "EDITOR",
    minutes: 60,
  });
  expect(
    (await guest.call("/accept", "POST", { token: editor.token })).role,
  ).toBe("EDITOR");
  await owner.call(checkout, "POST", { plan: "starter", annual: false });
  expect((await guest.call(url)).role).toBe("VIEWER");
  expect((await owner.call(url + "/invites"))[0].role).toBe("VIEWER");
  const share = url + "/sharing";
  expect((await owner.call(share)).legacy).toBe(2);
  const enabled = await owner.call(share, "PATCH", {
    type: "enabled",
    value: true,
  });
  expect(enabled).toMatchObject({
    publicAccess: false,
    role: "VIEWER",
    legacy: 0,
  });
  await guest.call(url, "GET", undefined, 404);
  await guest.call("/accept", "POST", { token: editor.token }, 404);
  await owner.call(share, "PATCH", { type: "role", role: "EDITOR" }, 403);
  await owner.call(share, "PATCH", {
    type: "invite",
    username: guest.username,
  });
  await owner.call(
    share,
    "PATCH",
    { type: "invite", username: guest.username },
    409,
  );
  await owner.call(
    share,
    "PATCH",
    { type: "permission", username: guest.username, role: "EDITOR" },
    403,
  );
  expect((await guest.call(url)).role).toBe("VIEWER");
  await owner.call(checkout, "POST", { plan: "team", annual: false });
  await owner.call(share, "PATCH", {
    type: "permission",
    username: guest.username,
    role: "EDITOR",
  });
  expect((await guest.call(url)).role).toBe("EDITOR");
  await owner.call(checkout, "POST", { plan: "starter", annual: false });
  expect((await guest.call(url)).role).toBe("VIEWER");
  const invite = await owner.call(path + "/invitations", "POST", {
    username: guest.username,
    role: "VIEWER",
  });
  await guest.call(path + "/invitations/" + invite.id + "/respond", "POST", {
    accept: true,
  });
  expect((await owner.me()).spaces[0]).toMatchObject({ used: 1, reserved: 0 });
}, 20000);
