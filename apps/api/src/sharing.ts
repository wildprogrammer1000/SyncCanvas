import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  ConflictException,
} from "@nestjs/common";
import { z } from "zod";
import { db, access, active, identity, parse, secret, summary } from "./access";
import { locked, manager } from "./team";
import { recheck } from "./collaboration";

const role = z.enum(["EDITOR", "VIEWER"]);
const username = z.string().trim().toLowerCase().min(1).max(254);
const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("rotate") }),
  z.object({ type: z.literal("enabled"), value: z.boolean() }),
  z.object({ type: z.literal("public"), value: z.boolean() }),
  z.object({ type: z.literal("role"), role }),
  z.object({ type: z.literal("invite"), username }),
  z.object({ type: z.literal("permission"), username, role: role.nullable() }),
  z.object({ type: z.literal("remove"), username }),
]);

async function settings(id: string, userId: string) {
  const board = await access(userId, id, true);
  const share = await db.boardShare.findUnique({
    where: { boardId: id },
    include: {
      recipients: {
        where: { invited: true },
        select: { role: true, user: { select: { username: true } } },
        orderBy: { user: { username: "asc" } },
      },
    },
  });
  return {
    enabled: share?.enabled ?? false,
    publicAccess: share?.publicAccess ?? false,
    role: share?.role ?? "VIEWER",
    token: share?.enabled ? share.token : null,
    viewerOnly: "viewerOnlySharing" in board && board.viewerOnlySharing,
    legacy: share
      ? 0
      : await db.invite.count({ where: { boardId: id, ...active() } }),
    recipients:
      share?.recipients.map((r) => ({
        username: r.user.username,
        role: r.role,
      })) ?? [],
  };
}
@Controller()
export class SharingController {
  @Get("boards/:id/sharing")
  async get(@Headers("authorization") header: string, @Param("id") id: string) {
    return settings(id, (await identity(header)).userId);
  }
  @Patch("boards/:id/sharing")
  async change(
    @Headers("authorization") header: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { userId } = await identity(header);
    const info = await access(userId, id, true);
    if (info.archived) throw new NotFoundException();
    const data = parse(action, body);
    const workspaceId = info.workspaceId!;
    await locked(workspaceId, async (tx, _, plan) => {
      await manager(tx, workspaceId, userId);
      if ("role" in data && data.role === "EDITOR" && plan === "starter")
        throw new ForbiddenException("Starter는 읽기 전용 공유만 가능합니다.");
      const where = { boardId: id };
      if (data.type === "enabled") {
        // Once migrated, previous time-limited grants must not bypass the switch or allowlist.
        await tx.invite.updateMany({
          where: { boardId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.boardShare.upsert({
          where,
          create: { boardId: id, token: secret(), enabled: data.value },
          update: {
            enabled: data.value,
            ...(!data.value ? { token: secret() } : {}),
          },
        });
        if (!data.value)
          await tx.shareRecipient.deleteMany({
            where: { boardId: id, invited: false },
          });
        return;
      }
      const share = await tx.boardShare.findUnique({ where });
      if (!share?.enabled)
        throw new ConflictException("공유 링크를 먼저 활성화하세요.");
      if (data.type === "rotate") {
        await tx.boardShare.update({ where, data: { token: secret() } });
        await tx.shareRecipient.deleteMany({
          where: { boardId: id, invited: false },
        });
        return;
      }
      if (data.type === "public") {
        await tx.boardShare.update({
          where,
          data: { publicAccess: data.value },
        });
        return;
      }
      if (data.type === "role") {
        await tx.boardShare.update({ where, data: { role: data.role } });
        return;
      }
      if (share.publicAccess)
        throw new ConflictException(
          "초대받은 사용자 범위에서 목록을 관리하세요.",
        );
      const user = await tx.user.findUnique({
        where: { username: data.username },
        select: { id: true },
      });
      if (!user) throw new BadRequestException("등록되지 않은 아이디입니다.");
      const key = { boardId: id, userId: user.id };
      if (data.type === "invite") {
        if (
          await tx.membership.findUnique({
            where: { userId_workspaceId: { userId: user.id, workspaceId } },
          })
        )
          throw new ConflictException(
            "이미 워크스페이스 멤버입니다. 멤버 관리에서 권한을 확인하세요.",
          );
        const previous = await tx.shareRecipient.findUnique({
          where: { boardId_userId: key },
        });
        if (previous?.invited)
          throw new ConflictException("이미 초대한 사용자입니다.");
        await tx.shareRecipient.upsert({
          where: { boardId_userId: key },
          create: key,
          update: { invited: true, role: null },
        });
      } else {
        const where = { ...key, invited: true };
        const result =
          data.type === "remove"
            ? await tx.shareRecipient.deleteMany({ where })
            : await tx.shareRecipient.updateMany({
                where,
                data: { role: data.role },
              });
        if (!result.count)
          throw new ConflictException("목록에 없는 사용자입니다.");
      }
    });
    await recheck(id);
    return settings(id, userId);
  }
  @Post("open-share")
  async open(
    @Headers("authorization") header: string | undefined,
    @Body() body: unknown,
  ) {
    const { token } = parse(z.object({ token: z.string().length(43) }), body);
    const share = await db.boardShare.findUnique({
      where: {
        token,
        enabled: true,
        board: { archived: false, workspace: { deletedAt: null } },
      },
      select: {
        publicAccess: true,
        role: true,
        board: {
          select: { ...summary, workspace: { select: { plan: true } } },
        },
      },
    });
    if (!share) throw new NotFoundException("사용할 수 없는 공유 링크입니다.");
    const { workspace, ...board } = share.board;
    if (!header) {
      if (!share.publicAccess) return { loginRequired: true };
      return {
        ...board,
        folderId: null,
        role: workspace?.plan === "starter" ? "VIEWER" : share.role,
      };
    }
    const { userId, user, expiresAt } = await identity(header);
    if (share.publicAccess) {
      const key = { userId, boardId: board.id };
      await db.$transaction(async (tx) => {
        // Serialize join and rotation so a stale link cannot recreate a grant.
        const valid = await tx.$queryRaw<
          { boardId: string }[]
        >`SELECT "boardId" FROM "BoardShare" WHERE "boardId"=${board.id} AND token=${token} AND enabled AND "publicAccess" FOR UPDATE`;
        if (!valid.length)
          throw new NotFoundException("사용할 수 없는 공유 링크입니다.");
        await tx.shareRecipient.upsert({
          where: { boardId_userId: key },
          create: { ...key, invited: false },
          update: {},
        });
      });
    }
    return {
      ...(await access(userId, board.id)),
      expiresAt,
      username: user.username,
    };
  }
}
