export const CURRENT_CONTENT_SCHEMA_VERSION = 2;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeRecord(obj: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    out[k] = v;
  }
  return out;
}

export function migrateDocumentContent(
  raw: Record<string, any> | null | undefined,
  fromVersion = 1
): { content: Record<string, any>; schemaVersion: number; migrated: boolean } {
  const base = raw && typeof raw === "object" && !Array.isArray(raw) ? sanitizeRecord(raw) : {};
  let version = Number.isFinite(fromVersion) && fromVersion >= 1 ? Math.floor(fromVersion) : 1;
  let migrated = false;

  if (version < 2) {
    if (!base.name && typeof base.fullName === "string" && base.fullName.trim()) {
      base.name = base.fullName.trim();
      migrated = true;
    }
    if (!base.role && typeof base.profession === "string" && base.profession.trim()) {
      base.role = base.profession.trim();
      migrated = true;
    }
    if (Array.isArray(base.experience)) {
      base.experience = base.experience.map((exp: any) => {
        if (!exp || typeof exp !== "object") return exp;
        if (!Array.isArray(exp.bullets) && typeof exp.description === "string" && exp.description.trim()) {
          const bullets = exp.description
            .split(/\r?\n/)
            .map((l: string) => l.replace(/^[\u2022\-*]\s*/, "").trim())
            .filter(Boolean);
          migrated = true;
          return { ...exp, bullets };
        }
        return exp;
      });
    }
    if (!base.coverLetter && base.cover && typeof base.cover === "object") {
      base.coverLetter = base.cover;
      migrated = true;
    }
    version = 2;
  }

  return { content: base, schemaVersion: CURRENT_CONTENT_SCHEMA_VERSION, migrated };
}
