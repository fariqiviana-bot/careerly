-- AlterTable
ALTER TABLE "User" ADD COLUMN "freeAiRewritesUsed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "freeSemanticAuditsUsed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "freeVisionImportsUsed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "entitlementExpiresAt" TIMESTAMP(3),
ADD COLUMN "entitlementOverridesJson" TEXT;