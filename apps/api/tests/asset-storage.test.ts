import { config } from "dotenv";
import { expect, test, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fork } from "node:child_process";
import { once } from "node:events";

test("공용 S3 버킷의 환경별 경로, 중복 업로드 및 CloudFront 원본 검증", async () => {
  // A CI integration server may already be running on the same test endpoint.
  const child =
    process.env.ASSET_TEST_ENDPOINT === "1"
      ? undefined
      : fork(new URL("./asset-endpoint.mjs", import.meta.url));
  const ready = child ? once(child, "message") : Promise.resolve();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("ASSET_TEST_ENDPOINT", "1");
  vi.stubEnv("ASSET_ENV", "local");
  config({ path: "apps/api/.env", quiet: true });
  const { db, digest } = await import("../src/access");
  const board = "test-" + randomUUID();
  try {
    await db.board.create({ data: { id: board, state: Buffer.from([0, 0]) } });
    await ready;
    const { assetKey, assetId, storeImage, readImage } =
      await import("../src/asset-storage");
    const bytes = Buffer.from("fixture");
    const id = assetId(bytes, "png");
    expect(assetKey("abc", id)).toBe("synccanvas-local/boards/abc/" + id);
    expect(assetKey("abc", id, true)).toBe("synccanvas/boards/abc/" + id);
    await storeImage(board, id, bytes);
    await storeImage(board, id, bytes);
    const rows = await db.boardAsset.findMany({ where: { boardId: board } });
    expect(rows).toHaveLength(1);
    const hash = createHash("sha256").update(rows[0]!.key).digest("hex");
    const response = await fetch(
      "http://127.0.0.1:4199/" +
        assetKey(digest(board), id) +
        "." +
        hash +
        ".enc",
    );
    expect(response.ok).toBe(true);
    const raw = Buffer.from(await response.arrayBuffer());
    expect(raw.length).toBe(bytes.length + 28);
    expect(raw.includes(bytes)).toBe(false);
    expect(await readImage(board, id, "png")).toEqual(bytes);
    await db.boardAsset.updateMany({
      where: { boardId: board },
      data: { size: 100 * 1024 * 1024 },
    });
    await expect(
      storeImage(
        board,
        assetId(Buffer.from("next"), "png"),
        Buffer.from("next"),
      ),
    ).rejects.toThrow(/100 MiB/);
  } finally {
    await db.board.deleteMany({ where: { id: board } });
    await db.$disconnect();
    child?.kill();
    vi.unstubAllEnvs();
  }
});

test("기존 디스크 이미지를 S3로 이전하지 않아도 읽을 수 있다", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sync-legacy-"));
  vi.stubEnv("ASSET_DIR", dir);
  try {
    const { assetId, readImage } = await import("../src/asset-storage");
    const board = randomUUID(),
      bytes = Buffer.from("legacy"),
      id = assetId(bytes, "png");
    const folder = join(dir, createHash("sha256").update(board).digest("hex"));
    await mkdir(folder);
    await writeFile(join(folder, id), bytes);
    expect(await readImage(board, id, "png")).toEqual(bytes);
  } finally {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  }
});
