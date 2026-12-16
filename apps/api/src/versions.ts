import {
  Controller,
  Delete,
  PayloadTooLargeException,
  Get,
  Post,
  Param,
  Headers,
  Body,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import * as Y from "yjs";
import { access, db, identity, parse } from "./access";
import { restoring, room, server } from "./collaboration";

const fields = {
  id: true,
  name: true,
  author: true,
  createdAt: true,
  automatic: true,
  generation: true,
};
const expected = z.object({ generation: z.number().int().nonnegative() });
async function member(header: string, id: string, manage = false) {
  const { userId, user } = await identity(header);
  const board = await access(userId, id, manage);
  if (!board.workspaceId || board.archived || board.role === "VIEWER")
    throw new ForbiddenException();
  return { author: user.username, generation: board.generation };
}
async function version(boardId: string, id: string) {
  const row = await db.boardVersion.findUnique({
    where: { boardId, id },
    select: { state: true },
  });
  if (!row) throw new NotFoundException();
  return row.state;
}
@Controller("boards/:id/versions")
export class VersionsController {
  @Get() async list(
    @Headers("authorization") h: string,
    @Param("id") id: string,
  ) {
    await member(h, id);
    return db.boardVersion.findMany({
      where: { boardId: id },
      select: fields,
      orderBy: { createdAt: "desc" },
    });
  }
  @Get(":key") async preview(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Param("key") key: string,
  ) {
    await member(h, id);
    return { state: Buffer.from(await version(id, key)).toString("base64") };
  }
  @Delete(":key")
  async remove(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Param("key") key: string,
  ) {
    await member(h, id, true);
    const result = await db.boardVersion.deleteMany({
      where: { id: key, boardId: id },
    });
    if (!result.count) throw new NotFoundException();
    return { ok: true };
  }
  @Post() async save(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { name, generation } = parse(
      expected.extend({ name: z.string().trim().min(1).max(80) }),
      body,
    );
    return this.capture(h, id, generation, name);
  }
  @Post(":key/restore") async restore(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Param("key") key: string,
    @Body() body: unknown,
  ) {
    return this.capture(
      h,
      id,
      parse(expected, body).generation,
      "복원 직전 자동 저장",
      key,
    );
  }
  private async capture(
    h: string,
    id: string,
    generation: number,
    name: string,
    key?: string,
  ) {
    const { author, generation: current } = await member(h, id, !!key);
    const target = key ? await version(id, key) : null;
    const label = room(id, generation);
    if (current !== generation || restoring.has(label))
      throw new ConflictException("최신 보드를 다시 열어 주세요.");
    let release: (() => void) | undefined;
    if (target)
      restoring.set(
        label,
        new Promise<void>((resolve) => {
          release = resolve;
        }),
      );
    try {
      const save = async () =>
        db.$transaction(async (tx) => {
          // Lock the durable fallback even when a room is unloading.
          const rows = await tx.$queryRaw<
            { state: Uint8Array }[]
          >`SELECT state FROM "Board" WHERE id=${id} AND generation=${generation} AND NOT archived FOR UPDATE`;
          if (!rows[0])
            throw new ConflictException("최신 보드를 다시 열어 주세요.");
          const live = server.hocuspocus.documents.get(label);
          const state = live
            ? Buffer.from(Y.encodeStateAsUpdate(live))
            : Buffer.from(rows[0].state);
          // The board row lock serializes competing manual and automatic saves.
          const [usage] = await tx.$queryRaw<
            { count: number; bytes: bigint }[]
          >`
            SELECT count(*)::int AS count, coalesce(sum(octet_length(state)),0)::bigint AS bytes
            FROM "BoardVersion" WHERE "boardId"=${id}`;
          if (
            !usage ||
            usage.count >= 30 ||
            Number(usage.bytes) + state.length > 32 * 1024 * 1024
          )
            throw new PayloadTooLargeException(
              "버전 한도(30개 또는 32 MiB)에 도달했습니다. 소유자 또는 관리자가 이전 버전을 삭제한 뒤 다시 시도하세요.",
            );
          const snapshot = await tx.boardVersion.create({
            data: {
              boardId: id,
              generation,
              name,
              author,
              state,
              automatic: !!target,
            },
            select: fields,
          });
          if (target)
            await tx.board.update({
              where: { id, generation },
              data: {
                generation: { increment: 1 },
                state: Buffer.from(target),
              },
            });
          return snapshot;
        });
      const doc = server.hocuspocus.documents.get(label);
      const result = await (doc ? doc.saveMutex.runExclusive(save) : save());
      if (target)
        for (const c of doc?.getConnections() ?? []) {
          c.readOnly = true;
          c.sendStateless("generation-changed");
          c.close({ code: 4403, reason: "Restored" });
        }
      return result;
    } finally {
      if (target) {
        restoring.delete(label);
        release?.();
      }
    }
  }
}
