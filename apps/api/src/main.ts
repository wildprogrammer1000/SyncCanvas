import "reflect-metadata";
import "dotenv/config";
import { VersionsController } from "./versions";
import { SharingController } from "./sharing";
import { AssetsController } from "./assets";
import { TeamController, locked, manager } from "./team";
import {
  Controller,
  Get,
  Ip,
  Header,
  Module,
  Post,
  Param,
  ForbiddenException,
  ConflictException,
  Body,
  Headers,
  Patch,
  Delete,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Prisma } from "@prisma/client";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { redis, createTrial } from "./demo";
import { metrics } from "./metrics";
import {
  db,
  parse,
  secret,
  digest,
  passwordKey,
  bearer,
  identity,
  access,
  workspace,
  summary,
  active,
} from "./access";
import { setup, recheck } from "./collaboration";

const usernameSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9가-힣_]{3,24}$/)
  .toLowerCase();
const credentials = z.object({
  username: usernameSchema,
  password: z.string().min(8).max(128),
});
const name = z.string().trim().min(1).max(80);
const auth = () => Headers("authorization");
async function signIn(userId: string) {
  const token = secret();
  await db.session.create({
    data: {
      hash: digest(token),
      userId,
      expiresAt: new Date(Date.now() + 7 * 86400000),
    },
  });
  return { token };
}
@Controller()
class AppController {
  @Get("health") async health() {
    await db.$queryRaw`SELECT 1`;
    return { database: "ok", redis: await redis.ping() };
  }
  @Get("health/metrics")
  @Header("Cache-Control", "no-store")
  stats(@Ip() ip: string, @Headers("x-forwarded-for") forwarded?: string) {
    if (
      forwarded !== undefined ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip)
    )
      throw new NotFoundException();
    return metrics();
  }
  @Post("demos") trial() {
    return createTrial();
  }
  @Post("username/check") async available(@Body() data: unknown) {
    const { username } = parse(z.object({ username: usernameSchema }), data);
    return {
      available: !(await db.user.findUnique({
        where: { username },
        select: { id: true },
      })),
    };
  }
  @Post("register") async register(@Body() data: unknown) {
    const { username, password } = parse(credentials, data);
    const salt = secret(),
      key = await passwordKey(password, salt);
    try {
      const user = await db.user.create({
        data: {
          username,
          password: salt + ":" + key.toString("hex"),
          memberships: {
            create: {
              role: "OWNER",
              workspace: { create: { name: "내 워크스페이스" } },
            },
          },
        },
      });
      return signIn(user.id);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      )
        throw new ConflictException("이미 가입한 아이디입니다.");
      throw e;
    }
  }
  @Post("login") async login(@Body() data: unknown) {
    const { username, password } = parse(
      credentials.extend({
        username: z.string().trim().min(1).max(254).toLowerCase(),
      }),
      data,
    );
    const user = await db.user.findUnique({ where: { username } });
    const [salt, key] = user?.password.split(":") ?? [];
    const actual = await passwordKey(password, salt ?? secret());
    if (!user || !key || !timingSafeEqual(actual, Buffer.from(key, "hex")))
      throw new UnauthorizedException(
        "아이디 또는 비밀번호가 일치하지 않습니다.",
      );
    return signIn(user.id);
  }
  @Post("logout") async logout(@auth() header: string) {
    await db.session.deleteMany({ where: { hash: bearer(header) } });
    await recheck();
    return { ok: true };
  }
  @Get("me") async me(@auth() header: string) {
    const { userId, user } = await identity(header);
    const memberships = await db.membership.findMany({
      where: { userId, workspace: { deletedAt: null } },
      orderBy: { workspaceId: "asc" },
      select: {
        role: true,
        workspace: {
          select: {
            id: true,
            name: true,
            seats: true,
            plan: true,
            annual: true,
            members: {
              select: {
                userId: true,
                role: true,
                user: { select: { username: true } },
              },
              orderBy: { role: "asc" },
            },
            invitations: {
              select: {
                id: true,
                role: true,
                recipient: { select: { username: true } },
              },
            },
            folders: { select: { id: true, name: true } },
            boards: { select: summary, orderBy: { updatedAt: "desc" } },
          },
        },
      },
    });
    const spaces = memberships.map(({ role, workspace }) => {
      const { members, invitations, boards, ...info } = workspace;
      const manage = role === "OWNER" || role === "ADMIN";
      return {
        ...info,
        role,
        boards: manage ? boards : boards.filter((b) => !b.archived),
        members: members.map((m) => ({
          id: m.userId,
          role: m.role,
          username: m.user.username,
        })),
        invitations: manage
          ? invitations.map((i) => ({
              id: i.id,
              role: i.role,
              username: i.recipient.username,
            }))
          : [],
        used: members.filter((m) => m.role !== "VIEWER").length,
        reserved: invitations.filter((i) => i.role !== "VIEWER").length,
      };
    });
    const inbox = await db.workspaceInvite.findMany({
      where: { recipientId: userId, workspace: { deletedAt: null } },
      select: {
        id: true,
        role: true,
        workspace: { select: { id: true, name: true } },
        sender: { select: { username: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const shared = await db.board.findMany({
      where: {
        archived: false,
        workspace: { deletedAt: null, members: { none: { userId } } },
        OR: [
          { sharing: null, grants: { some: { userId, invite: active() } } },
          {
            sharing: {
              enabled: true,
              OR: [
                { publicAccess: true, recipients: { some: { userId } } },
                { recipients: { some: { userId, invited: true } } },
              ],
            },
          },
        ],
      },
      select: { id: true, name: true, updatedAt: true },
    });
    return { ...user, spaces, shared, inbox };
  }
  @Post("workspaces") async createSpace(
    @auth() header: string,
    @Body() body: unknown,
  ) {
    const { userId } = await identity(header);
    return db.workspace.create({
      data: {
        ...parse(z.object({ name }), body),
        members: { create: { userId, role: "OWNER" } },
      },
    });
  }
  @Post("workspaces/:id/folders") async createFolder(
    @auth() header: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    await workspace((await identity(header)).userId, id);
    return db.folder.create({
      data: { workspaceId: id, ...parse(z.object({ name }), body) },
    });
  }
  @Post("workspaces/:id/boards") async createBoard(
    @auth() header: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    await workspace((await identity(header)).userId, id);
    const data = parse(
      z.object({ name, folderId: z.string().nullable().optional() }),
      body,
    );
    await this.folder(id, data.folderId);
    return db.board.create({
      data: { ...data, workspaceId: id, state: Buffer.from([0, 0]) },
      select: summary,
    });
  }
  private async folder(workspaceId: string, folderId?: string | null) {
    if (
      folderId != null &&
      !(await db.folder.findFirst({ where: { id: folderId, workspaceId } }))
    )
      throw new NotFoundException();
  }
  @Get("boards/:id") async get(
    @auth() header: string,
    @Param("id") id: string,
  ) {
    const { userId, user, expiresAt } = await identity(header);
    return {
      ...(await access(userId, id)),
      expiresAt,
      username: user.username,
    };
  }
  @Delete("boards/:id")
  async deleteBoard(@auth() header: string, @Param("id") id: string) {
    const { userId } = await identity(header);
    const { workspaceId } = await access(userId, id, true);
    if (!workspaceId) throw new NotFoundException();
    await locked(workspaceId, async (tx) => {
      await manager(tx, workspaceId, userId);
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "Board" WHERE id=${id} AND "workspaceId"=${workspaceId} FOR UPDATE`;
      if (!rows.length) throw new NotFoundException();
      // Legacy invitations and grants predate the cascading share relations.
      await tx.boardGrant.deleteMany({ where: { boardId: id } });
      await tx.invite.deleteMany({ where: { boardId: id } });
      await tx.board.delete({ where: { id } });
    });
    await recheck(id);
    return { id };
  }
  @Patch("boards/:id") async change(
    @auth() header: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const board = await access((await identity(header)).userId, id, true);
    const data = parse(
      z
        .object({
          name: name.optional(),
          archived: z.boolean().optional(),
          folderId: z.string().nullable().optional(),
        })
        .strict(),
      body,
    );
    await this.folder(board.workspaceId!, data.folderId);
    const result = await db.board.update({
      where: { id },
      data,
      select: summary,
    });
    if (data.archived) await recheck(id);
    return result;
  }
  @Get("boards/:id/invites") async links(
    @auth() header: string,
    @Param("id") id: string,
  ) {
    await access((await identity(header)).userId, id, true);
    return db.invite.findMany({
      where: { boardId: id },
      select: {
        id: true,
        role: true,
        expiresAt: true,
        revokedAt: true,
        _count: { select: { grants: true } },
      },
      orderBy: { id: "desc" },
    });
  }
  @Post("boards/:id/invites") async invite(
    @auth() header: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const board = await access((await identity(header)).userId, id, true);
    if (board.archived) throw new NotFoundException();
    const { role, minutes } = parse(
      z.object({
        role: z.enum(["EDITOR", "VIEWER"]),
        minutes: z.number().int().min(1).max(43200),
      }),
      body,
    );
    const token = secret();
    const invite = await locked(board.workspaceId!, async (tx, _, plan) => {
      if (await tx.boardShare.findUnique({ where: { boardId: id } }))
        throw new ConflictException("공유 링크 설정을 사용하세요.");
      if (plan === "starter" && role === "EDITOR")
        throw new ForbiddenException(
          "Starter에서는 열람 링크만 발급할 수 있습니다.",
        );
      return tx.invite.create({
        data: {
          boardId: id,
          hash: digest(token),
          role,
          expiresAt: new Date(Date.now() + minutes * 60000),
        },
        select: { id: true, expiresAt: true },
      });
    });
    return { ...invite, token };
  }
  @Delete("boards/:id/invites/:link") async revoke(
    @auth() header: string,
    @Param("id") id: string,
    @Param("link") link: string,
  ) {
    await access((await identity(header)).userId, id, true);
    const result = await db.invite.updateMany({
      where: { id: link, boardId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!result.count) throw new NotFoundException();
    await recheck(id);
    return { ok: true };
  }
  @Post("accept") async accept(@auth() header: string, @Body() body: unknown) {
    const { userId } = await identity(header);
    const { token } = parse(z.object({ token: z.string().length(43) }), body);
    const invite = await db.invite.findFirst({
      where: {
        hash: digest(token),
        ...active(),
        board: { archived: false, workspace: { deletedAt: null } },
      },
    });
    if (!invite)
      throw new NotFoundException("초대가 만료되었거나 회수되었습니다.");
    const { boardId, id: inviteId } = invite;
    await db.boardGrant.upsert({
      where: { userId_inviteId: { userId, inviteId } },
      create: { userId, inviteId, boardId },
      update: {},
    });
    await recheck(boardId);
    return access(userId, boardId);
  }
}
@Module({
  controllers: [
    AppController,
    TeamController,
    AssetsController,
    SharingController,
    VersionsController,
  ],
})
class AppModule {}
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const port = Number(process.env.PORT);
  app.enableCors({
    origin: process.env.SITE_URL || [
      "http://127.0.0.1:" + (port - 1000),
      "http://localhost:" + (port - 1000),
    ],
  });
  await setup();
  await app.listen(port, process.env.BIND_ADDRESS || "127.0.0.1");
}
bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
