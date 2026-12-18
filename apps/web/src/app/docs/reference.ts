// [method, path, access, request → response]
export const endpoints = {
  "계정과 서비스": [
    ["GET", "/health", "공개", "연결 확인 → database, redis"],
    ["POST", "/demos", "공개", "체험 보드 생성 → id"],
    ["POST", "/username/check", "공개", "username → available"],
    ["POST", "/register", "공개", "username, password → token"],
    ["POST", "/login", "공개", "username, password → token"],
    ["POST", "/logout", "로그인", "세션 폐기 → ok"],
    ["GET", "/me", "로그인", "계정 조회 → username, spaces, shared, inbox"],
  ],
  "워크스페이스와 멤버": [
    ["POST", "/workspaces", "로그인", "name → 소유자로 참여한 워크스페이스"],
    ["DELETE", "/workspaces/:id", "소유자", "삭제 표시 및 초대 정리 → ok"],
    [
      "POST",
      "/workspaces/:id/demo-checkout",
      "소유자",
      "plan, annual, seats? → plan, seats, annual (모의 결제)",
    ],
    [
      "GET",
      "/workspaces/:id/lookup",
      "관리",
      "?username=아이디 → username, status",
    ],
    ["POST", "/workspaces/:id/invitations", "관리", "username, role → id"],
    [
      "POST",
      "/workspaces/:id/invitations/:inviteId/respond",
      "수신자",
      "accept (boolean) → ok",
    ],
    [
      "DELETE",
      "/workspaces/:id/invitations/:inviteId",
      "관리",
      "초대 취소 → ok",
    ],
    ["PATCH", "/workspaces/:id/members/:target", "관리", "role → ok"],
    ["DELETE", "/workspaces/:id/members/:target", "관리", "멤버 제거 → ok"],
    ["POST", "/workspaces/:id/folders", "편집 멤버", "name → 폴더"],
    [
      "POST",
      "/workspaces/:id/boards",
      "편집 멤버",
      "name, folderId? → 보드 요약",
    ],
  ],
  "보드와 이미지": [
    [
      "GET",
      "/boards/:id",
      "로그인·접근 가능",
      "보드 요약, role, workspaceId, username, expiresAt",
    ],
    ["PATCH", "/boards/:id", "관리", "name?, archived?, folderId? → 보드 요약"],
    ["DELETE", "/boards/:id", "관리", "영구 삭제 → id"],
    [
      "POST",
      "/boards/:board/assets",
      "편집",
      "multipart/form-data의 image 1개 → id",
    ],
    [
      "GET",
      "/boards/:board/assets/:id",
      "열람 이상",
      "이미지 바이너리 (private, no-store)",
    ],
  ],
  "공유와 기간제 초대": [
    [
      "GET",
      "/boards/:id/sharing",
      "관리",
      "활성 여부, 공개 범위, 역할, 토큰, 수신자 목록 조회",
    ],
    [
      "PATCH",
      "/boards/:id/sharing",
      "관리",
      "type별 변경 명령 → 갱신된 공유 설정",
    ],
    [
      "POST",
      "/open-share",
      "링크 소지자",
      "token → 보드와 역할 또는 { loginRequired: true }",
    ],
    ["GET", "/boards/:id/invites", "관리", "기간제 초대 목록 조회"],
    [
      "POST",
      "/boards/:id/invites",
      "관리",
      "role, minutes (1~43,200) → id, expiresAt, token",
    ],
    ["DELETE", "/boards/:id/invites/:link", "관리", "기간제 초대 회수 → ok"],
    ["POST", "/accept", "로그인", "token → 보드와 역할"],
  ],
  "버전 기록": [
    [
      "GET",
      "/boards/:id/versions",
      "편집 멤버",
      "최신순 버전 목록 (state 제외)",
    ],
    [
      "POST",
      "/boards/:id/versions",
      "편집 멤버",
      "name, generation → 저장한 버전 정보",
    ],
    [
      "GET",
      "/boards/:id/versions/:key",
      "편집 멤버",
      "미리 보기 → state (Base64)",
    ],
    ["DELETE", "/boards/:id/versions/:key", "관리", "버전 삭제 → ok"],
    [
      "POST",
      "/boards/:id/versions/:key/restore",
      "관리",
      "generation → 복원 직전 자동 저장한 버전 정보",
    ],
  ],
} as const;

export const models = [
  [
    "User",
    "id",
    "username은 고유하며 password에는 솔트과 scrypt 결과를 저장한다.",
  ],
  [
    "Session",
    "hash",
    "userId → User. 원본 토큰 대신 SHA-256 해시로 조회하고 expiresAt으로 만료를 판단한다.",
  ],
  [
    "Workspace",
    "id",
    "plan, annual, seats로 요금 조건을 관리한다. deletedAt이 있으면 접근 대상에서 제외한다.",
  ],
  [
    "Membership",
    "userId + workspaceId",
    "User와 Workspace를 연결한다. role은 OWNER, ADMIN, EDITOR, VIEWER 중 하나다.",
  ],
  [
    "WorkspaceInvite",
    "id",
    "senderId와 recipientId는 User를 참조한다. 같은 workspaceId와 recipientId 조합은 한 번만 허용한다.",
  ],
  [
    "Folder",
    "id",
    "workspaceId → Workspace. 보드가 같은 공간의 폴더만 참조하도록 (id, workspaceId)도 고유하다.",
  ],
  [
    "Board",
    "id",
    "workspaceId와 folderId는 선택 값이다. archived는 보관 여부, generation은 복원 세대, state는 Yjs 바이너리다.",
  ],
  [
    "BoardVersion",
    "id",
    "boardId → Board. state, generation, author, name, automatic을 보관한다. (boardId, createdAt) 인덱스로 이력을 조회한다.",
  ],
  [
    "BoardAsset",
    "boardId + id",
    "Board.assetNamespace로 보드별 저장 경로를 구분한다. key는 복호화 키, size는 크기다.",
  ],
  [
    "BoardShare",
    "boardId",
    "Board당 최대 하나다. 고유 token, enabled, publicAccess, 기본 role을 관리한다.",
  ],
  [
    "ShareRecipient",
    "boardId + userId",
    "BoardShare와 User를 연결한다. invited는 직접 초대 여부다. 비공개 공유에서 role이 비어 있으면 기본 역할을 따른다.",
  ],
  [
    "Invite",
    "id",
    "기간제 초대다. boardId, 고유 hash, role, expiresAt, revokedAt으로 유효성을 판단한다.",
  ],
  [
    "BoardGrant",
    "userId + inviteId",
    "수락한 User를 (inviteId, boardId)로 Invite에 연결한다. 원래 초대가 만료되거나 회수되면 효력을 잃는다.",
  ],
];
