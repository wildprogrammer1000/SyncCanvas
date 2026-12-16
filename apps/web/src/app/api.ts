export type Item = { id: string; name: string };
export type Board = Item & {
  folderId: string | null;
  archived: boolean;
  updatedAt: string;
};
export type TeamRole = keyof typeof roles;
export type Member = { id: string; username: string; role: TeamRole };
export type Space = Item & {
  plan: keyof typeof import("../../../api/src/plans.json");
  annual: boolean;
  folders: Item[];
  boards: Board[];
  role: TeamRole;
  members: Member[];
  invitations: Member[];
  seats: number;
  used: number;
  reserved: number;
};
export type Account = {
  username: string;
  spaces: Space[];
  shared: Board[];
  inbox: {
    id: string;
    role: TeamRole;
    workspace: Item;
    sender: { username: string };
  }[];
};
export const roles = {
  ADMIN: "관리자",
  OWNER: "소유자",
  EDITOR: "편집자",
  VIEWER: "열람자",
} as const;
export type OpenBoard = Board & {
  generation: number;
  expiresAt?: string;
  workspaceId?: string | null;
  viewerOnlySharing?: boolean;
  username: string;
  role: keyof typeof roles;
};
export const sessionKey = "sync.session";
export async function request<T>(
  path: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const token = sessionStorage.getItem(sessionKey);
  const response = await fetch(
    (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4100") + path,
    {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(data),
      cache: "no-store",
    },
  );
  const body = await response.json();
  if (!response.ok) {
    if (response.status === 401 && token && path !== "/login") {
      sessionStorage.removeItem(sessionKey);
      location.reload();
    }
    throw new Error(
      response.status === 404 && path.startsWith("/boards/")
        ? "보드를 찾을 수 없거나 접근 권한이 없습니다."
        : body.message || "요청에 실패했습니다.",
    );
  }
  return body;
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : "다시 시도하세요.";
}
