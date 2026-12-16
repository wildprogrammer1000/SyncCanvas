-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "annual" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "plan" TEXT NOT NULL DEFAULT 'starter';

