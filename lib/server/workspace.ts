import type { Document as PrismaDoc, DocumentVersion, MasterProfile } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { CURRENT_CONTENT_SCHEMA_VERSION, migrateDocumentContent } from "@/lib/server/content-migration";

export const MAX_VERSIONS_PER_DOC = 30;
export const TRASH_RETENTION_DAYS = 30;

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function pruneDocumentVersions(documentId: string): Promise<void> {
  const overflow = await prisma.documentVersion.findMany({
    where: { documentId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: MAX_VERSIONS_PER_DOC,
    select: { id: true },
  });
  if (overflow.length > 0) {
    await prisma.documentVersion.deleteMany({
      where: { id: { in: overflow.map((o) => o.id) } },
    });
  }
}

export async function purgeExpiredTrashForUser(userId: string): Promise<number> {
  const cutoff = new Date(Date.now() - TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const expired = await prisma.document.findFirst({
    where: { userId, deletedAt: { lt: cutoff } },
    select: { id: true },
  });
  if (!expired) return 0;
  const res = await prisma.document.deleteMany({
    where: { userId, deletedAt: { lt: cutoff } },
  });
  return res.count;
}

export function serializeDocument(
  doc: PrismaDoc & { versions?: DocumentVersion[] }
) {
  const rawContent = safeJsonParse<Record<string, any>>(doc.contentJson, {});
  const { content, schemaVersion } = migrateDocumentContent(rawContent, doc.schemaVersion ?? 1);

  return {
    id: doc.id,
    type: doc.type,
    slug: doc.slug ?? undefined,
    title: doc.title,
    seriesId: doc.seriesId,
    series: doc.seriesId,
    template: doc.seriesId,
    activeTab: doc.activeTab,
    language: doc.language,
    accent: doc.accent,
    font: doc.font,
    score: doc.score,
    pinned: doc.pinned,
    label: doc.label ?? undefined,
    schemaVersion,
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    tailoredJobTitle: doc.targetJobTitle ?? undefined,
    tailoredCompany: doc.targetCompany ?? undefined,
    tailoredJd: doc.targetJd ?? undefined,
    content,
    settings: safeJsonParse<Record<string, any>>(doc.settingsJson, {}),
    visibility: safeJsonParse<Record<string, boolean>>(doc.visibilityJson, {}),
    sectionOrder: safeJsonParse<any[]>(doc.sectionOrderJson, []),
    customLabels: safeJsonParse<Record<string, string>>(doc.customLabelsJson, {}),
    headerFooter: safeJsonParse<Record<string, any>>(doc.headerFooterJson, {
      headerText: "",
      footerText: "",
      pageNumbering: "none",
    }),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    versions: doc.versions ? doc.versions.map(serializeVersion) : undefined,
  };
}

export function serializeDocumentSummary(doc: {
  id: string;
  type: string;
  slug: string | null;
  title: string;
  seriesId: string;
  activeTab: string;
  language: string;
  accent: string;
  font: string;
  score: number;
  pinned: boolean;
  label: string | null;
  schemaVersion: number;
  targetJobTitle: string | null;
  targetCompany: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: doc.id,
    type: doc.type,
    slug: doc.slug ?? undefined,
    title: doc.title,
    seriesId: doc.seriesId,
    series: doc.seriesId,
    template: doc.seriesId,
    activeTab: doc.activeTab,
    language: doc.language,
    accent: doc.accent,
    font: doc.font,
    score: doc.score,
    pinned: doc.pinned,
    label: doc.label ?? undefined,
    schemaVersion: doc.schemaVersion ?? CURRENT_CONTENT_SCHEMA_VERSION,
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    tailoredJobTitle: doc.targetJobTitle ?? undefined,
    tailoredCompany: doc.targetCompany ?? undefined,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializeVersion(v: DocumentVersion) {
  const rawContent = safeJsonParse<Record<string, any>>(v.contentJson, {});
  const { content, schemaVersion } = migrateDocumentContent(rawContent, v.schemaVersion ?? 1);
  return {
    id: v.id,
    documentId: v.documentId,
    label: v.label,
    trigger: v.trigger,
    seriesId: v.seriesId,
    template: v.seriesId,
    schemaVersion,
    content,
    settings: safeJsonParse<Record<string, any>>(v.settingsJson, {}),
    visibility: safeJsonParse<Record<string, boolean>>(v.visibilityJson, {}),
    sectionOrder: safeJsonParse<any[]>(v.sectionOrderJson, []),
    customLabels: safeJsonParse<Record<string, string>>(v.customLabelsJson, {}),
    headerFooter: safeJsonParse<Record<string, any>>(v.headerFooterJson, {
      headerText: "",
      footerText: "",
      pageNumbering: "none",
    }),
    savedAt: v.createdAt.toISOString(),
    createdAt: v.createdAt.toISOString(),
  };
}

export function serializeMasterProfile(mp: MasterProfile) {
  return {
    id: mp.id,
    contact: safeJsonParse<Record<string, any>>(mp.contactJson, {}),
    summary: mp.summary,
    experience: safeJsonParse<any[]>(mp.experienceJson, []),
    education: safeJsonParse<any[]>(mp.educationJson, []),
    skills: safeJsonParse<any[]>(mp.skillsJson, []),
    technicalSkills: safeJsonParse<any[]>(mp.technicalSkillsJson, []),
    certifications: safeJsonParse<any[]>(mp.certificationsJson, []),
    courses: safeJsonParse<any[]>(mp.coursesJson, []),
    awards: safeJsonParse<any[]>(mp.awardsJson, []),
    volunteering: safeJsonParse<any[]>(mp.volunteeringJson, []),
    memberships: safeJsonParse<any[]>(mp.membershipsJson, []),
    languages: safeJsonParse<any[]>(mp.languagesJson, []),
    projects: safeJsonParse<any[]>(mp.projectsJson, []),
    publications: safeJsonParse<any[]>(mp.publicationsJson, []),
    references: safeJsonParse<any[]>(mp.referencesJson, []),
    updatedAt: mp.updatedAt.toISOString(),
  };
}
