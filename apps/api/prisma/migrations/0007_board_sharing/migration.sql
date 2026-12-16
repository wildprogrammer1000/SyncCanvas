-- CreateTable
CREATE TABLE "BoardShare" (
    "boardId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "publicAccess" BOOLEAN NOT NULL DEFAULT false,
    "role" "Role" NOT NULL DEFAULT 'VIEWER',

    CONSTRAINT "BoardShare_pkey" PRIMARY KEY ("boardId")
);

-- CreateTable
CREATE TABLE "ShareRecipient" (
    "boardId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "invited" BOOLEAN NOT NULL DEFAULT true,
    "role" "Role",

    CONSTRAINT "ShareRecipient_pkey" PRIMARY KEY ("boardId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "BoardShare_token_key" ON "BoardShare"("token");

-- CreateIndex
CREATE INDEX "ShareRecipient_userId_idx" ON "ShareRecipient"("userId");

-- AddForeignKey
ALTER TABLE "BoardShare" ADD CONSTRAINT "BoardShare_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareRecipient" ADD CONSTRAINT "ShareRecipient_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "BoardShare"("boardId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareRecipient" ADD CONSTRAINT "ShareRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

