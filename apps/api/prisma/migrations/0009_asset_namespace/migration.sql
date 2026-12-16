-- AlterTable
ALTER TABLE "Board" ADD COLUMN     "assetNamespace" UUID NOT NULL DEFAULT gen_random_uuid();

