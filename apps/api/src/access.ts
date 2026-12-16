import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { PrismaClient, Role } from "@prisma/client";
import { randomBytes, createHash, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";

export const db = new PrismaClient();
export const secret = () => randomBytes(32).toString("base64url");
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const derive = promisify(scrypt);
export const passwordKey = async (password: string, salt: string) =>
  (await derive(password, salt, 64)) as Buffer;
export function parse<T>(schema: z.ZodType<T>, data: unknown) {
  const result = schema.safeParse(data);
  if (!result.success) throw new BadRequestException("입력 형식을 확인하세요.");
  return result.data;
}
export async function session(hash: string) {
  const row = await db.session.findUnique({
    where: { hash },
    select: {
      userId: true,
      expiresAt: true,
      user: { select: { username: true } },
    },
  });
  if (!row || row.expiresAt <= new Date())
    throw new UnauthorizedException("다시 로그인하세요.");
  return row;
}
export const credential = (token: string) =>
  token.startsWith("share:") ? token : digest(token);
export const bearer = (header?: string) =>
  credential(header?.startsWith("Bearer ") ? header.slice(7) : "");
export const identity = (header?: string) => session(bearer(header));
export const active = () => ({
  revokedAt: null,
  expiresAt: { gt: new Date() },
});
export const summary = {
  generation: true,
  id: true,
  name: true,
  folderId: true,
  archived: true,
  updatedAt: true,
};
export async function workspace(userId: string, workspaceId: string) {
  const member = await db.membership.findUnique({
    where: {
      userId_workspaceId: { userId, workspaceId },
      workspace: { deletedAt: null },
    },
  });
  if (!member || member.role === "VIEWER") throw new NotFoundException();
}
export async function access(userId: string, id: string, manage = false) {
  const board = await db.board.findUnique({
    where: { id, workspace: { deletedAt: null } },
    select: {
      ...summary,
      workspaceId: true,
      workspace: {
        select: {
          plan: true,
          members: { where: { userId }, select: { role: true } },
        },
      },
      sharing: {
        select: {
          enabled: true,
          publicAccess: true,
          role: true,
          recipients: {
            where: { userId },
            select: { invited: true, role: true },
          },
        },
      },
      grants: {
        where: { userId, invite: active() },
        select: { invite: { select: { role: true } } },
      },
    },
  });
  if (!board?.workspaceId) throw new NotFoundException();
  const { workspace, grants, sharing, ...info } = board;
  const role = workspace?.members[0]?.role;
  if (role === "OWNER" || role === "ADMIN")
    return { ...info, role, viewerOnlySharing: workspace?.plan === "starter" };
  if (role && !manage && !info.archived) return { ...info, role };
  if (manage || info.archived) throw new NotFoundException();
  const recipient = sharing?.recipients[0];
  if (sharing) {
    if (
      !sharing.enabled ||
      !recipient ||
      (!sharing.publicAccess && !recipient.invited)
    )
      throw new NotFoundException("초대받은 계정으로만 열 수 있습니다.");
    const level = sharing.publicAccess
      ? sharing.role
      : (recipient.role ?? sharing.role);
    return {
      ...info,
      folderId: null,
      workspaceId: null,
      role: workspace?.plan === "starter" ? Role.VIEWER : level,
    };
  }
  if (!grants.length) throw new NotFoundException();
  return {
    ...info,
    folderId: null,
    workspaceId: null,
    role:
      workspace?.plan !== "starter" &&
      grants.some((g) => g.invite.role === "EDITOR")
        ? Role.EDITOR
        : Role.VIEWER,
  };
}
export const isDemo = (name: string) =>
  name === "demo" ||
  (!process.env.SITE_URL && /^test-[a-z0-9-]{1,64}$/.test(name));
export async function permission(
  hash: string,
  id: string,
  generation?: number,
) {
  if (hash.startsWith("share:")) {
    const link = await db.boardShare.findUnique({
      where: {
        boardId: id,
        token: hash.slice(6),
        enabled: true,
        publicAccess: true,
        board: { generation, archived: false, workspace: { deletedAt: null } },
      },
      select: {
        role: true,
        board: { select: { workspace: { select: { plan: true } } } },
      },
    });
    if (!link) throw new NotFoundException();
    return link.board.workspace?.plan === "starter" ? Role.VIEWER : link.role;
  }
  const { userId } = await session(hash);
  const board = await access(userId, id);
  if (
    board.archived ||
    (generation !== undefined && board.generation !== generation)
  )
    throw new NotFoundException();
  return board.role;
}
