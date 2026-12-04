-- Farnavi SaaS Production PostgreSQL Baseline Migration (Phase 2)
-- Apply in production via: npx prisma migrate deploy (NEVER db push)

CREATE TABLE IF NOT EXISTS "User" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL DEFAULT 'Farnavi User',
  "plan" TEXT NOT NULL DEFAULT 'free',
  "passwordHash" TEXT,
  "emailVerifiedAt" TIMESTAMP(3),
  "googleId" TEXT,
  "trialStartedAt" TIMESTAMP(3),
  "trialEndsAt" TIMESTAMP(3),
  "proUntil" TIMESTAMP(3),
  "aiWordsUsed" INTEGER NOT NULL DEFAULT 0,
  "aiQuotaResetAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "User_googleId_key" ON "User"("googleId");

CREATE TABLE IF NOT EXISTS "Session" (
  "id" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Session_tokenHash_key" ON "Session"("tokenHash");
CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId");
CREATE INDEX IF NOT EXISTS "Session_expiresAt_idx" ON "Session"("expiresAt");

CREATE TABLE IF NOT EXISTS "AuthToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuthToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "AuthToken_tokenHash_key" ON "AuthToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "AuthToken_userId_type_idx" ON "AuthToken"("userId", "type");
CREATE INDEX IF NOT EXISTS "AuthToken_expiresAt_idx" ON "AuthToken"("expiresAt");

CREATE TABLE IF NOT EXISTS "MasterProfile" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "contactJson" TEXT NOT NULL DEFAULT '{}',
  "summary" TEXT NOT NULL DEFAULT '',
  "experienceJson" TEXT NOT NULL DEFAULT '[]',
  "educationJson" TEXT NOT NULL DEFAULT '[]',
  "skillsJson" TEXT NOT NULL DEFAULT '[]',
  "technicalSkillsJson" TEXT NOT NULL DEFAULT '[]',
  "certificationsJson" TEXT NOT NULL DEFAULT '[]',
  "coursesJson" TEXT NOT NULL DEFAULT '[]',
  "awardsJson" TEXT NOT NULL DEFAULT '[]',
  "volunteeringJson" TEXT NOT NULL DEFAULT '[]',
  "membershipsJson" TEXT NOT NULL DEFAULT '[]',
  "languagesJson" TEXT NOT NULL DEFAULT '[]',
  "projectsJson" TEXT NOT NULL DEFAULT '[]',
  "publicationsJson" TEXT NOT NULL DEFAULT '[]',
  "referencesJson" TEXT NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MasterProfile_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MasterProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "MasterProfile_userId_key" ON "MasterProfile"("userId");

CREATE TABLE IF NOT EXISTS "Document" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "slug" TEXT,
  "type" TEXT NOT NULL DEFAULT 'resume',
  "title" TEXT NOT NULL DEFAULT 'Untitled Resume',
  "seriesId" TEXT NOT NULL DEFAULT '11',
  "activeTab" TEXT NOT NULL DEFAULT 'resume',
  "language" TEXT NOT NULL DEFAULT 'English',
  "accent" TEXT NOT NULL DEFAULT '#202124',
  "font" TEXT NOT NULL DEFAULT 'Merriweather',
  "score" INTEGER NOT NULL DEFAULT 0,
  "pinned" BOOLEAN NOT NULL DEFAULT false,
  "label" TEXT,
  "targetJobTitle" TEXT,
  "targetCompany" TEXT,
  "targetJd" TEXT,
  "schemaVersion" INTEGER NOT NULL DEFAULT 2,
  "contentJson" TEXT NOT NULL DEFAULT '{}',
  "settingsJson" TEXT NOT NULL DEFAULT '{}',
  "visibilityJson" TEXT NOT NULL DEFAULT '{}',
  "sectionOrderJson" TEXT NOT NULL DEFAULT '[]',
  "customLabelsJson" TEXT NOT NULL DEFAULT '{}',
  "headerFooterJson" TEXT NOT NULL DEFAULT '{}',
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Document_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Document_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Document_slug_key" ON "Document"("slug");
CREATE INDEX IF NOT EXISTS "Document_userId_updatedAt_idx" ON "Document"("userId", "updatedAt");
CREATE INDEX IF NOT EXISTS "Document_userId_deletedAt_updatedAt_idx" ON "Document"("userId", "deletedAt", "updatedAt");

CREATE TABLE IF NOT EXISTS "DocumentVersion" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "label" TEXT NOT NULL DEFAULT 'Saved Snapshot',
  "trigger" TEXT NOT NULL DEFAULT 'manual',
  "seriesId" TEXT NOT NULL DEFAULT '11',
  "schemaVersion" INTEGER NOT NULL DEFAULT 2,
  "contentJson" TEXT NOT NULL DEFAULT '{}',
  "settingsJson" TEXT NOT NULL DEFAULT '{}',
  "visibilityJson" TEXT NOT NULL DEFAULT '{}',
  "sectionOrderJson" TEXT NOT NULL DEFAULT '[]',
  "customLabelsJson" TEXT NOT NULL DEFAULT '{}',
  "headerFooterJson" TEXT NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "DocumentVersion_documentId_createdAt_idx" ON "DocumentVersion"("documentId", "createdAt");

CREATE TABLE IF NOT EXISTS "ShareLink" (
  "id" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "showContact" BOOLEAN NOT NULL DEFAULT true,
  "viewCount" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShareLink_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShareLink_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ShareLink_token_key" ON "ShareLink"("token");
CREATE INDEX IF NOT EXISTS "ShareLink_documentId_idx" ON "ShareLink"("documentId");

CREATE TABLE IF NOT EXISTS "JobApplication" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "company" TEXT NOT NULL,
  "url" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'saved',
  "location" TEXT NOT NULL DEFAULT 'Remote',
  "salary" TEXT NOT NULL DEFAULT '',
  "notes" TEXT NOT NULL DEFAULT '',
  "date" TEXT NOT NULL DEFAULT '',
  "resumeId" TEXT,
  "coverId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "JobApplication_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "JobApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "JobApplication_userId_createdAt_idx" ON "JobApplication"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "JobApplication_userId_status_idx" ON "JobApplication"("userId", "status");

CREATE TABLE IF NOT EXISTS "InterviewSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "company" TEXT NOT NULL,
  "seniority" TEXT NOT NULL DEFAULT 'Mid',
  "mode" TEXT NOT NULL DEFAULT 'Basic',
  "resumeId" TEXT,
  "answersJson" TEXT NOT NULL DEFAULT '[]',
  "score" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InterviewSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InterviewSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "InterviewSession_userId_createdAt_idx" ON "InterviewSession"("userId", "createdAt");

CREATE TABLE IF NOT EXISTS "MediaAsset" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "documentId" TEXT,
  "kind" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "width" INTEGER,
  "height" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MediaAsset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MediaAsset_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "MediaAsset_storageKey_key" ON "MediaAsset"("storageKey");
CREATE INDEX IF NOT EXISTS "MediaAsset_userId_idx" ON "MediaAsset"("userId");
CREATE INDEX IF NOT EXISTS "MediaAsset_documentId_idx" ON "MediaAsset"("documentId");

CREATE TABLE IF NOT EXISTS "BillingWebhookEvent" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'processed',
  "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingWebhookEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BillingWebhookEvent_eventId_key" ON "BillingWebhookEvent"("eventId");
CREATE INDEX IF NOT EXISTS "BillingWebhookEvent_provider_processedAt_idx" ON "BillingWebhookEvent"("provider", "processedAt");
