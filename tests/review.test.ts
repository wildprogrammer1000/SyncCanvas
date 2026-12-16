import { test, expect } from "vitest";
import { chromium, type Page } from "@playwright/test";
import { readFile, copyFile, writeFile } from "node:fs/promises";
import { arrange, snap, expand } from "../apps/web/src/app/arrange";
import type { Shape } from "../apps/web/src/app/geometry";

test("회전 경계와 그룹을 기준으로 정렬·간격·스냅을 계산한다", () => {
  const shape = (id: string, x: number, w: number): Shape => ({
    id,
    x,
    y: 50,
    w,
    h: 20,
    color: "#5946df",
    order: 0,
    angle: 0,
    text: "",
    type: "rect",
  });
  const a = shape("a", 10, 20),
    b = shape("b", 45, 40),
    c = shape("c", 110, 20);
  expect(arrange([a, b, c], "x").map((s) => s.x)).toEqual([10, 60, 110]);
  expect(
    arrange([a, { ...b, angle: Math.PI / 2 }, c], "l").map((s) =>
      Math.round(s.x),
    ),
  ).toEqual([10, 10, 10]);
  const group = [{ ...a, group: "one" }, { ...b, group: "one" }, c];
  expect(expand(group, ["a"])).toEqual(["a", "b"]);
  expect(arrange(group, "r").map((s) => s.x)).toEqual([65, 100, 110]);
  expect(snap([{ ...c, x: 33 }], [a], 1).items[0]!.x).toBe(30);
  expect(snap([{ ...c, x: 33 }], [a], 2).items[0]!.x).toBe(33);
});

const home = "http://127.0.0.1:3100",
  api = "http://127.0.0.1:4100";
const evidence = process.env.P5_EVIDENCE;
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function user(prefix: string) {
  const username = prefix + crypto.randomUUID().slice(0, 5);
  const { token } = await (
    await fetch(api + "/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password: crypto.randomUUID() }),
    })
  ).json();
  async function call(path: string, body?: unknown) {
    const response = await fetch(api + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    expect(response.ok, path).toBe(true);
    return response.json();
  }
  return { username, token, call };
}
test("이미지 검증, 그룹·멘션·해결, 열람 링크와 모바일 확대, PNG/SVG 출력", async () => {
  const [owner, viewer, outsider] = await Promise.all([
    user("min_"),
    user("yuna_"),
    user("test_"),
  ]);
  const workspace = (await owner.call("/me")).spaces[0];
  const { id } = await owner.call("/workspaces/" + workspace.id + "/boards", {
    name: "온보딩 · 첫 화면 리뷰",
  });
  const path = "/boards/" + id;
  const link = await owner.call(path + "/invites", {
    role: "VIEWER",
    minutes: 60,
  });
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 820 },
      recordVideo: evidence
        ? { dir: evidence, size: { width: 1360, height: 820 } }
        : undefined,
    });
    const other = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    for (const [p, account] of [
      [page, owner],
      [other, viewer],
    ] as const) {
      p.setDefaultTimeout(8500);
      await p.addInitScript(
        (t) => sessionStorage.setItem("sync.session", t),
        account.token,
      );
    }
    const click = async (name: string) => {
      await button(page, name).click();
      if (evidence) await page.waitForTimeout(350);
    };
    const canvas = page.locator("canvas"),
      point = (x: number, y: number) => canvas.click({ position: { x, y } });
    await page.goto(home + "/?board=" + id);
    await page.getByText("실시간 연결됨").waitFor();
    await other.goto(home + "/?join=1#invite=" + link.token);
    await button(other, "초대 수락").click();
    await page.getByLabel("참여자 2명").waitFor();
    const png = Buffer.from(
      await page.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 320;
        c.height = 180;
        const g = c.getContext("2d")!;
        g.fillStyle = "#e9e6ff";
        g.fillRect(0, 0, 320, 180);
        for (const [i, color] of ["#9081ff", "#6755de", "#4831bd"].entries()) {
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(75, 111 - i * 22);
          g.lineTo(160, 75 - i * 22);
          g.lineTo(245, 111 - i * 22);
          g.lineTo(160, 147 - i * 22);
          g.fill();
        }
        g.fillStyle = "white";
        g.beginPath();
        g.arc(160, 68, 12, 0, Math.PI * 2);
        g.fill();
        return c.toDataURL().split(",")[1]!;
      }),
      "base64",
    );
    const upload = (token: string, buffer: Buffer) =>
      page.request.post(api + path + "/assets", {
        headers: { Authorization: "Bearer " + token },
        multipart: {
          image: { name: "preview.png", mimeType: "image/png", buffer },
        },
      });
    expect((await upload(viewer.token, png)).status()).toBe(403);
    expect((await upload(owner.token, Buffer.from("not a png"))).status()).toBe(
      400,
    );
    await click("사각형 추가");
    await point(214, 376);
    await point(886, 401);
    await click("선택");
    await click("사각형 1");
    await page.keyboard.down("Shift");
    await click("사각형 2");
    await page.keyboard.up("Shift");
    await click("위쪽 정렬");
    await click("그룹화");
    await page.keyboard.press("Escape");
    await page
      .locator(".layers button[data-row]")
      .filter({ hasText: "그룹" })
      .click();
    await click("그룹 해제");
    await click("사각형 2");
    await click("초록");
    await click("선 추가");
    const box = (await canvas.boundingBox())!;
    async function line(from: number, to: number) {
      await page.mouse.move(box.x + from, box.y + 376);
      await page.mouse.down();
      await page.mouse.move(box.x + to, box.y + 376, { steps: 8 });
      await page.mouse.up();
    }
    await line(284, 378);
    await line(722, 816);
    await click("이미지 추가");
    const file = page.getByLabel("이미지 파일");
    await file.setInputFiles({
      name: "bad.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("broken"),
    });
    await button(page, "재시도").waitFor();
    await click("취소");
    await click("이미지 추가");
    await page.route("**/boards/" + id + "/assets", (r) => r.abort(), {
      times: 1,
    });
    await file.setInputFiles({
      name: "preview.png",
      mimeType: "image/png",
      buffer: png,
    });
    await click("재시도");
    await button(page, "이미지 5").waitFor();
    const text = async (x: number, y: number, value: string) => {
      await click("텍스트 추가");
      await point(x, y);
      const input = page.getByLabel("텍스트 입력");
      await input.fill(value);
      await input.press("Enter");
    };
    await text(444, 185, "첫 방문에서 협업까지");
    await text(168, 478, "회원가입");
    await text(486, 478, "내 보드 열기");
    await text(837, 478, "팀원 초대");
    await click("이미지 5");
    await click("댓글");
    await page
      .getByLabel("참여자 멘션")
      .selectOption({ label: viewer.username });
    await page.getByLabel("댓글 내용").press("End");
    await page.keyboard.insertText("첫 화면의 로고 크기를 확인해 주세요.");
    await click("댓글 등록");
    await button(other, "댓글").click();
    await button(other, "내 멘션").click();
    await other.getByText(/첫 화면의 로고/).waitFor();
    expect(await button(other, "해결").count()).toBe(0);
    if (evidence) await page.waitForTimeout(1300);
    await click("해결");
    await other.getByText("해결됨").waitFor();
    await button(other, "닫기").click();
    await click("닫기");
    const download = async (format: string, selected = false) => {
      await click("내보내기");
      if (selected)
        await page.getByLabel("내보낼 범위").selectOption("selected");
      const file = page.waitForEvent("download");
      await click(format + " 저장");
      const saved = await file;
      if (evidence)
        await saved.saveAs(evidence + "/" + saved.suggestedFilename());
      return readFile(await saved.path());
    };
    const crop = await download("PNG", true);
    expect([crop.readUInt32BE(16), crop.readUInt32BE(20)]).toEqual([352, 212]);
    const single = await download("SVG", true);
    expect(single.toString()).not.toContain("회원가입");
    expect(single.toString()).toContain(
      "data:image/png;base64," + png.toString("base64"),
    );
    const pngBoard = await download("PNG"),
      svgBoard = await download("SVG");
    expect(svgBoard.toString()).toContain("첫 방문에서 협업까지");
    expect(svgBoard.toString().match(/<(?:rect|image|text|line) /g)).toEqual([
      "<rect ",
      "<rect ",
      "<rect ",
      "<line ",
      "<line ",
      "<image ",
      "<text ",
      "<text ",
      "<text ",
      "<text ",
    ]);
    const comparison = await page.evaluate(
      async ([a, b]) => {
        async function pixels(src: string) {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const g = c.getContext("2d")!;
          g.drawImage(img, 0, 0);
          return {
            w: c.width,
            h: c.height,
            pixels: g.getImageData(0, 0, c.width, c.height).data,
          };
        }
        const one = await pixels(a!),
          two = await pixels(b!);
        let diff = 0,
          edge = 0;
        for (let i = 0; i < one.pixels.length; i += 4) {
          if (
            [0, 1, 2].some(
              (k) => Math.abs(one.pixels[i + k]! - two.pixels[i + k]!) > 30,
            )
          )
            diff++;
          const x = (i / 4) % one.w,
            y = Math.floor(i / 4 / one.w);
          if (
            (x < 4 || y < 4 || x >= one.w - 4 || y >= one.h - 4) &&
            (one.pixels[i]! < 250 || two.pixels[i]! < 250)
          )
            edge++;
        }
        return {
          size: [one.w, one.h],
          svgSize: [two.w, two.h],
          diff: diff / (one.w * one.h),
          edge,
        };
      },
      [
        "data:image/png;base64," + pngBoard.toString("base64"),
        "data:image/svg+xml;base64," + svgBoard.toString("base64"),
      ],
    );
    if (evidence)
      await writeFile(
        evidence + "/comparison.json",
        JSON.stringify(comparison),
      );
    expect(comparison.size).toEqual(comparison.svgSize);
    expect(comparison.edge).toBe(0);
    expect(comparison.diff).toBeLessThan(0.02);
    const { id: asset } = await (await upload(owner.token, png)).json();
    const get = (token: string) =>
      page.request.get(api + path + "/assets/" + asset, {
        headers: { Authorization: "Bearer " + token },
      });
    expect((await get(outsider.token)).status()).toBe(404);
    expect(await (await get(viewer.token)).body()).toEqual(png);
    await page.locator(".save.saved").waitFor();
    await other.reload();
    await other.locator(".viewing").waitFor();
    await button(other, "내보내기").waitFor();
    await button(other, "전체 보기").click();
    expect(await other.evaluate(() => document.body.scrollWidth)).toBe(390);
    const zoom = button(other, "배율 초기화");
    const before = await zoom.innerText();
    const session = await other.context().newCDPSession(other);
    for (const [type, d] of [
      ["touchStart", 30],
      ["touchMove", 60],
      ["touchEnd", 0],
    ] as const)
      await session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: d
          ? [
              { x: 195 - d, y: 400, id: 1 },
              { x: 195 + d, y: 400, id: 2 },
            ]
          : [],
      });
    await expect.poll(() => zoom.innerText()).not.toBe(before);
    expect(await button(other, "이미지 추가").count()).toBe(0);
    await button(other, "댓글").click();
    await other.getByText("해결됨").waitFor();
    await page.keyboard.press("Escape");
    await click("전체 보기");
    if (evidence) {
      await page.waitForTimeout(1200);
      await page.screenshot({ path: evidence + "/desktop.png" });
      await button(other, "닫기").click();
      await button(other, "전체 보기").click();
      await other.screenshot({ path: evidence + "/mobile.png" });
      const video = page.video()!;
      await page.close();
      await copyFile(await video.path(), evidence + "/review.webm");
    }
  } finally {
    await browser.close();
  }
}, 70000);
