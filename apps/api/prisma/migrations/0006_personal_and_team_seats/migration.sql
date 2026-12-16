BEGIN;
ALTER TABLE "Workspace" ALTER COLUMN "seats" SET DEFAULT 1;

-- Preserve existing collaborators, reservations and active editing links.
UPDATE "Workspace" w SET plan = 'team'
WHERE plan = 'starter' AND (
  EXISTS (SELECT 1 FROM "Membership" m WHERE m."workspaceId" = w.id AND m.role IN ('ADMIN','EDITOR'))
  OR EXISTS (SELECT 1 FROM "WorkspaceInvite" i WHERE i."workspaceId" = w.id AND i.role <> 'VIEWER')
  OR EXISTS (SELECT 1 FROM "Invite" i JOIN "Board" b ON b.id = i."boardId"
    WHERE b."workspaceId" = w.id AND i.role = 'EDITOR' AND i."revokedAt" IS NULL AND i."expiresAt" > NOW())
);
UPDATE "Workspace" w SET seats = GREATEST(
  CASE plan WHEN 'starter' THEN 1 WHEN 'team' THEN 5 ELSE 20 END,
  (SELECT COUNT(*) FROM "Membership" m WHERE m."workspaceId" = w.id AND m.role <> 'VIEWER')
  + (SELECT COUNT(*) FROM "WorkspaceInvite" i WHERE i."workspaceId" = w.id AND i.role <> 'VIEWER')
);
COMMIT;
