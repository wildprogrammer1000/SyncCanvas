import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { db, digest, isDemo } from "./access";

const Bucket = "seungjuh";
const test =
  process.env.NODE_ENV === "test" && process.env.ASSET_TEST_ENDPOINT === "1";
const endpoint = "http://127.0.0.1:4199";
const cdn = test ? endpoint : "https://storage.seungjuh.com";
const s3 = new S3Client({
  region: "ap-northeast-2",
  maxAttempts: 3,
  ...(test
    ? {
        endpoint,
        forcePathStyle: true,
        credentials: { accessKeyId: "test", secretAccessKey: "test" },
      }
    : {}),
});

export function assetKey(
  namespace: string,
  id: string,
  production = process.env.ASSET_ENV === "production" ||
    (!process.env.ASSET_ENV &&
      process.env.SITE_URL === "https://synccanvas.seungjuh.com"),
) {
  return (
    (production ? "synccanvas" : "synccanvas-local") +
    "/boards/" +
    namespace +
    "/" +
    id
  );
}

// Keep the CDN namespace out of client-visible board data and Yjs updates.
async function keyFor(board: string, id: string) {
  // A demo room may not have had its first autosave yet.
  if (isDemo(board)) return assetKey(digest(board), id);
  const row = await db.board.findUnique({
    where: { id: board },
    select: { assetNamespace: true },
  });
  if (!row) throw new NotFoundException();
  return assetKey(row.assetNamespace, id);
}

export function assetId(bytes: Buffer, format: string) {
  return createHash("sha256").update(bytes).digest("base64url") + "." + format;
}

export async function storeImage(
  board: string,
  id: string,
  type: string,
  bytes: Buffer,
) {
  const Key = await keyFor(board, id);
  try {
    await s3.send(
      new PutObjectCommand({
        Bucket,
        Key,
        Body: bytes,
        ContentType: type,
        CacheControl: "public, max-age=31536000, immutable",
        IfNoneMatch: "*",
      }),
      { abortSignal: AbortSignal.timeout(30000) },
    );
  } catch (e) {
    if (e instanceof Error && e.name === "PreconditionFailed") return;
    console.error(
      "S3 image upload failed",
      e instanceof Error ? e.name : "unknown",
    );
    throw new ServiceUnavailableException(
      "이미지를 저장하지 못했습니다. 잠시 후 다시 시도하세요.",
    );
  }
}

export async function readImage(board: string, id: string, format: string) {
  // Old documents reference the same content IDs. Never write new files here.
  try {
    return await readFile(
      join(process.env.ASSET_DIR || ".board-assets", digest(board), id),
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  const Key = await keyFor(board, id);
  try {
    const res = await fetch(cdn + "/" + Key, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const bytes = Buffer.from(await res.arrayBuffer());
      if (assetId(bytes, format) === id) return bytes;
    } else await res.body?.cancel();
  } catch {
    // A cold CDN or cached negative response must not break a new upload.
  }
  try {
    const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key }), {
      abortSignal: AbortSignal.timeout(10000),
    });
    if (Body) {
      const bytes = Buffer.from(await Body.transformToByteArray());
      if (assetId(bytes, format) === id) return bytes;
    }
  } catch (e) {
    if (
      e instanceof Error &&
      ["NoSuchKey", "NotFound", "AccessDenied"].includes(e.name)
    )
      throw new NotFoundException();
    console.error(
      "S3 image read failed",
      e instanceof Error ? e.name : "unknown",
    );
  }
  throw new ServiceUnavailableException("이미지를 불러오지 못했습니다.");
}
