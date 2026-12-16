import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  PayloadTooLargeException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  createHash,
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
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

// The shared CDN can serve only ciphertext for new objects. Never put the
// decryption key in the object, Yjs document, URL or browser response.
function protectedPath(path: string, key: Uint8Array) {
  return path + "." + createHash("sha256").update(key).digest("hex") + ".enc";
}
async function reserve(boardId: string, id: string, size: number) {
  return db.$transaction(async (tx) => {
    const board = await tx.board.findUniqueOrThrow({
      where: { id: boardId },
      select: { workspaceId: true },
    });
    const workspaceId = board.workspaceId;
    if (workspaceId)
      await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id=${workspaceId} FOR UPDATE`;
    else
      await tx.$queryRaw`SELECT id FROM "Board" WHERE id=${boardId} FOR UPDATE`;
    const existing = await tx.boardAsset.findUnique({
      where: { boardId_id: { boardId, id } },
    });
    if (existing) return existing.key;
    const usage = await tx.boardAsset.aggregate({
      where: workspaceId ? { board: { workspaceId } } : { boardId },
      _sum: { size: true },
    });
    if ((usage._sum.size ?? 0) + size > 100 * 1024 * 1024)
      throw new PayloadTooLargeException(
        "워크스페이스 이미지 저장 한도(100 MiB)를 초과했습니다.",
      );
    const key = randomBytes(32);
    await tx.boardAsset.create({ data: { boardId, id, size, key } });
    return key;
  });
}
export async function storeImage(board: string, id: string, bytes: Buffer) {
  const path = await keyFor(board, id);
  const key = await reserve(board, id, bytes.length);
  const Key = protectedPath(path, key);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(Key));
  const body = Buffer.concat([
    nonce,
    cipher.update(bytes),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  try {
    await s3.send(
      new PutObjectCommand({
        Bucket,
        Key,
        Body: body,
        ContentType: "application/octet-stream",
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
  const path = await keyFor(board, id);
  const entry = await db.boardAsset.findUnique({
    where: { boardId_id: { boardId: board, id } },
  });
  const Key = entry ? protectedPath(path, entry.key) : path;
  function decode(body: Buffer) {
    let bytes = body;
    if (entry) {
      const cipher = createDecipheriv(
        "aes-256-gcm",
        entry.key,
        body.subarray(0, 12),
      );
      cipher.setAAD(Buffer.from(Key));
      cipher.setAuthTag(body.subarray(-16));
      bytes = Buffer.concat([
        cipher.update(body.subarray(12, -16)),
        cipher.final(),
      ]);
    }
    if (assetId(bytes, format) !== id) throw new Error("Image integrity error");
    return bytes;
  }
  // Never populate a public CDN cache with legacy plaintext.
  if (entry)
    try {
      const res = await fetch(cdn + "/" + Key, {
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        return decode(Buffer.from(await res.arrayBuffer()));
      } else await res.body?.cancel();
    } catch {
      // A cold CDN or cached negative response must not break a new upload.
    }
  try {
    const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key }), {
      abortSignal: AbortSignal.timeout(10000),
    });
    if (Body) {
      return decode(Buffer.from(await Body.transformToByteArray()));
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
