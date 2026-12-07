-- AlterTable
ALTER TABLE "User" ADD COLUMN "proVisionImportsUsed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "proVisionQuotaResetAt" TIMESTAMP(3);