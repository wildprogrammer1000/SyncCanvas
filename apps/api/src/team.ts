import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { db, identity, parse } from "./access";
import plans from "./plans.json";
import { recheck } from "./collaboration";

const username = z.string().trim().min(1).max(254).toLowerCase();
const role = z.enum(["ADMIN", "EDITOR", "VIEWER"]);
const auth = () => Headers("authorization");
type Tx = Prisma.TransactionClient;
const key = (workspaceId: string, userId: string) => ({
  userId_workspaceId: { workspaceId, userId },
});
export async function manager(
  tx: Tx,
  id: string,
  userId: string,
  target?: Role,
) {
  const member = await tx.membership.findUnique({
    where: { ...key(id, userId), workspace: { deletedAt: null } },
  });
  if (!member) throw new NotFoundException();
  if (
    member.role !== "OWNER" &&
    (member.role !== "ADMIN" || target === "ADMIN")
  )
    throw new ForbiddenException("이 작업을 수행할 권한이 없습니다.");
  return member.role;
}
// Invitations reserve capacity. Serialize grants, promotions and cancellations on the same row.
export async function locked<T>(
  id: string,
  fn: (tx: Tx, seats: number, plan: string) => Promise<T>,
) {
  return db.$transaction(async (tx) => {
    const [space] = await tx.$queryRaw<
      { seats: number; plan: string }[]
    >`SELECT seats, plan FROM "Workspace" WHERE id=${id} AND "deletedAt" IS NULL FOR UPDATE`;
    if (!space) throw new NotFoundException();
    return fn(tx, space.seats, space.plan);
  });
}
async function allocated(tx: Tx, workspaceId: string) {
  const where = { workspaceId, role: { not: Role.VIEWER } };
  const used = await tx.membership.count({ where });
  const pending = await tx.workspaceInvite.count({ where });
  return used + pending;
}
async function reserve(tx: Tx, workspaceId: string, seats: number) {
  if ((await allocated(tx, workspaceId)) >= seats)
    throw new ConflictException(
      "남은 시트가 없습니다. 열람자로 초대하거나 시트를 비워 주세요.",
    );
}
@Controller("workspaces/:id")
export class TeamController {
  // Demo only: the server never receives billing or card details.
  @Post("demo-checkout") async checkout(
    @auth() header: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { userId } = await identity(header);
    const {
      plan,
      annual,
      seats: requested,
    } = parse(
      z
        .object({
          plan: z.enum(["starter", "team", "enterprise"]),
          annual: z.boolean(),
          seats: z.number().int().min(1).max(plans.team.maxSeats).optional(),
        })
        .strict(),
      body,
    );
    const result = await locked(id, async (tx) => {
      if ((await manager(tx, id, userId)) !== "OWNER")
        throw new ForbiddenException("소유자만 요금제를 변경할 수 있습니다.");
      const seats = requested ?? plans[plan].seats;
      if (
        seats < plans[plan].seats ||
        (plan !== "team" && seats !== plans[plan].seats)
      )
        throw new BadRequestException("요금제의 시트 수를 확인하세요.");
      if ((await allocated(tx, id)) > seats)
        throw new ConflictException(
          "사용 중이거나 예약된 시트가 새 요금제의 한도를 초과합니다.",
        );
      if (plan === "starter") {
        await tx.boardShare.updateMany({
          where: { board: { workspaceId: id } },
          data: { role: "VIEWER" },
        });
        await tx.shareRecipient.updateMany({
          where: { sharing: { board: { workspaceId: id } } },
          data: { role: null },
        });
        await tx.invite.updateMany({
          where: {
            board: { workspaceId: id },
            role: "EDITOR",
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
          data: { role: "VIEWER" },
        });
      }
      return tx.workspace.update({
        where: { id },
        data: { plan, seats, annual: plan !== "starter" && annual },
        select: { plan: true, seats: true, annual: true },
      });
    });
    if (plan === "starter") await recheck();
    return result;
  }
  @Get("lookup") async lookup(
    @auth() header: string,
    @Param("id") id: string,
    @Query("username") value: string,
  ) {
    const { userId } = await identity(header);
    await manager(db, id, userId);
    const user = await db.user.findUnique({
      where: { username: parse(username, value) },
      select: {
        username: true,
        memberships: { where: { workspaceId: id }, select: { role: true } },
        received: { where: { workspaceId: id }, select: { id: true } },
      },
    });
    return {
      username: user?.username ?? null,
      status: !user
        ? "missing"
        : user.memberships.length
          ? "member"
          : user.received.length
            ? "pending"
            : "available",
    };
  }
  @Post("invitations") async invite(
    @auth() header: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { userId } = await identity(header);
    const data = parse(z.object({ username, role }), body);
    return locked(id, async (tx, seats) => {
      await manager(tx, id, userId, data.role);
      const target = await tx.user.findUnique({
        where: { username: data.username },
        select: { id: true },
      });
      if (!target) throw new NotFoundException("등록되지 않은 아이디입니다.");
      if (await tx.membership.findUnique({ where: key(id, target.id) }))
        throw new ConflictException("이미 참여한 멤버입니다.");
      if (
        await tx.workspaceInvite.findUnique({
          where: {
            workspaceId_recipientId: {
              workspaceId: id,
              recipientId: target.id,
            },
          },
        })
      )
        throw new ConflictException("이미 초대했습니다.");
      if (data.role !== "VIEWER") await reserve(tx, id, seats);
      return tx.workspaceInvite.create({
        data: {
          workspaceId: id,
          recipientId: target.id,
          senderId: userId,
          role: data.role,
        },
        select: { id: true },
      });
    });
  }
  @Post("invitations/:inviteId/respond") async respond(
    @auth() header: string,
    @Param("id") id: string,
    @Param("inviteId") inviteId: string,
    @Body() body: unknown,
  ) {
    const { userId } = await identity(header);
    const { accept } = parse(z.object({ accept: z.boolean() }), body);
    await locked(id, async (tx) => {
      const invitation = await tx.workspaceInvite.findFirst({
        where: { id: inviteId, workspaceId: id, recipientId: userId },
      });
      if (!invitation) throw new NotFoundException();
      await tx.workspaceInvite.delete({ where: { id: inviteId } });
      if (accept)
        await tx.membership.create({
          data: { workspaceId: id, userId, role: invitation.role },
        });
    });
    if (accept) await recheck();
    return { ok: true };
  }
  @Delete("invitations/:inviteId") async cancel(
    @auth() header: string,
    @Param("id") id: string,
    @Param("inviteId") inviteId: string,
  ) {
    const { userId } = await identity(header);
    return locked(id, async (tx) => {
      const invitation = await tx.workspaceInvite.findFirst({
        where: { id: inviteId, workspaceId: id },
      });
      if (!invitation) throw new NotFoundException();
      await manager(tx, id, userId, invitation.role);
      await tx.workspaceInvite.delete({ where: { id: inviteId } });
      return { ok: true };
    });
  }
  @Patch("members/:target") async change(
    @auth() header: string,
    @Param("id") id: string,
    @Param("target") target: string,
    @Body() body: unknown,
  ) {
    return this.modify(
      header,
      id,
      target,
      parse(z.object({ role }), body).role,
    );
  }
  @Delete("members/:target") async remove(
    @auth() header: string,
    @Param("id") id: string,
    @Param("target") target: string,
  ) {
    return this.modify(header, id, target);
  }
  private async modify(
    header: string,
    id: string,
    target: string,
    next?: Role,
  ) {
    const { userId } = await identity(header);
    await locked(id, async (tx, seats) => {
      const where = key(id, target);
      const actor = await manager(tx, id, userId, next);
      const member = await tx.membership.findUnique({ where });
      if (!member) throw new NotFoundException();
      if (
        member.role === "OWNER" ||
        (actor === "ADMIN" && member.role === "ADMIN")
      )
        throw new ForbiddenException("해당 멤버는 변경할 수 없습니다.");
      if (member.role === "ADMIN" && next !== "ADMIN")
        await tx.workspaceInvite.deleteMany({
          where: { workspaceId: id, senderId: target },
        });
      if (next) {
        if (member.role === "VIEWER" && next !== "VIEWER")
          await reserve(tx, id, seats);
        await tx.membership.update({ where, data: { role: next } });
      } else await tx.membership.delete({ where });
    });
    await recheck();
    return { ok: true };
  }
  @Delete() async archive(@auth() header: string, @Param("id") id: string) {
    const { userId } = await identity(header);
    await locked(id, async (tx) => {
      if ((await manager(tx, id, userId)) !== "OWNER")
        throw new ForbiddenException();
      await tx.workspaceInvite.deleteMany({ where: { workspaceId: id } });
      await tx.workspace.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    });
    await recheck();
    return { ok: true };
  }
}
