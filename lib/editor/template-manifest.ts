/**
 * FARNAVI EDITOR — TEMPLATE MANIFEST (Task 2)
 * Maps ONLY the 8 real Farnavi template series (2, 3, 4, 11, 12, 14, 22, 24).
 * Defines the 6 universal block types, allowed areas (main | sidebar),
 * default sections, and lossless section reconciliation on template switch.
 */
import type { SeriesId } from "./schema";
import { TEMPLATE_CATALOG } from "@/lib/template-catalog";

export type UniversalBlockType =
  | "entries"
  | "tags"
  | "levels"
  | "text"
  | "key-value"
  | "quote";

export type SectionArea = "header" | "main" | "sidebar";
export type SupportLevel = "native" | "fallback";

export interface TemplateSectionSpec {
  support: SupportLevel;
  defaultArea: SectionArea;
  allowedAreas: SectionArea[];
  blockType: UniversalBlockType;
}

export interface TemplateManifest {
  seriesId: SeriesId;
  name: string;
  columns: 1 | 2;
  atsSafe: boolean;
  supportsPhoto: boolean;
  supportsRoleIntro: boolean;
  maxPages: 2 | 3;
  sidebarLimit: number;
  defaultSections: string[];
  sections: Record<string, TemplateSectionSpec>;
}

export const UNIVERSAL_BLOCK_TYPES: UniversalBlockType[] = [
  "entries",
  "tags",
  "levels",
  "text",
  "key-value",
  "quote",
];

export const DEFAULT_SECTION_BLOCKS: Record<string, UniversalBlockType> = {
  personal: "key-value",
  summary: "text",
  experience: "entries",
  education: "entries",
  certifications: "entries",
  skills: "tags",
  Languages: "levels",
  Projects: "entries",
  Awards: "entries",
  Volunteering: "entries",
  Publications: "entries",
  Courses: "entries",
  Conferences: "entries",
  Hobbies: "tags",
  References: "quote",
};

function makeSectionMap(columns: 1 | 2): Record<string, TemplateSectionSpec> {
  const sideOrMain: SectionArea = columns === 2 ? "sidebar" : "main";
  const allBody: SectionArea[] = columns === 2 ? ["main", "sidebar"] : ["main"];
  return {
    personal: { support: "native", defaultArea: "header", allowedAreas: ["header"], blockType: "key-value" },
    summary: { support: "native", defaultArea: "main", allowedAreas: ["main"], blockType: "text" },
    experience: { support: "native", defaultArea: "main", allowedAreas: ["main"], blockType: "entries" },
    education: { support: "native", defaultArea: sideOrMain, allowedAreas: allBody, blockType: "entries" },
    certifications: { support: "native", defaultArea: "main", allowedAreas: allBody, blockType: "entries" },
    skills: { support: "native", defaultArea: sideOrMain, allowedAreas: allBody, blockType: "tags" },
    Languages: { support: columns === 2 ? "native" : "fallback", defaultArea: sideOrMain, allowedAreas: allBody, blockType: "levels" },
    Projects: { support: "fallback", defaultArea: "main", allowedAreas: allBody, blockType: "entries" },
    Awards: { support: "fallback", defaultArea: "main", allowedAreas: allBody, blockType: "entries" },
    Volunteering: { support: "fallback", defaultArea: "main", allowedAreas: allBody, blockType: "entries" },
    Publications: { support: "fallback", defaultArea: "main", allowedAreas: allBody, blockType: "entries" },
    Courses: { support: "fallback", defaultArea: "main", allowedAreas: allBody, blockType: "entries" },
    Conferences: { support: "fallback", defaultArea: "main", allowedAreas: allBody, blockType: "entries" },
    Hobbies: { support: "fallback", defaultArea: sideOrMain, allowedAreas: allBody, blockType: "tags" },
    References: { support: "native", defaultArea: "main", allowedAreas: allBody, blockType: "quote" },
  };
}

function seriesName(id: SeriesId): string {
  const entry = TEMPLATE_CATALOG.find((t) => t.id === id);
  return entry?.name || `Series ${id}`;
}

export const TEMPLATE_MANIFESTS: Record<SeriesId, TemplateManifest> = {
  "2": {
    seriesId: "2",
    name: seriesName("2"),
    columns: 2,
    atsSafe: false,
    supportsPhoto: true,
    supportsRoleIntro: true,
    maxPages: 3,
    sidebarLimit: 4,
    defaultSections: ["personal", "summary", "experience", "skills", "education", "certifications"],
    sections: makeSectionMap(2),
  },
  "3": {
    seriesId: "3",
    name: seriesName("3"),
    columns: 2,
    atsSafe: false,
    supportsPhoto: true,
    supportsRoleIntro: true,
    maxPages: 3,
    sidebarLimit: 4,
    defaultSections: ["personal", "summary", "experience", "skills", "education", "certifications"],
    sections: makeSectionMap(2),
  },
  "4": {
    seriesId: "4",
    name: seriesName("4"),
    columns: 2,
    atsSafe: false,
    supportsPhoto: true,
    supportsRoleIntro: true,
    maxPages: 3,
    sidebarLimit: 4,
    defaultSections: ["personal", "summary", "experience", "skills", "education", "certifications"],
    sections: makeSectionMap(2),
  },
  "11": {
    seriesId: "11",
    name: seriesName("11"),
    columns: 1,
    atsSafe: true,
    supportsPhoto: false,
    supportsRoleIntro: true,
    maxPages: 2,
    sidebarLimit: 0,
    defaultSections: ["personal", "summary", "skills", "experience", "education", "certifications"],
    sections: makeSectionMap(1),
  },
  "12": {
    seriesId: "12",
    name: seriesName("12"),
    columns: 1,
    atsSafe: true,
    supportsPhoto: false,
    supportsRoleIntro: true,
    maxPages: 2,
    sidebarLimit: 0,
    defaultSections: ["personal", "summary", "skills", "experience", "education", "certifications"],
    sections: makeSectionMap(1),
  },
  "14": {
    seriesId: "14",
    name: seriesName("14"),
    columns: 1,
    atsSafe: true,
    supportsPhoto: false,
    supportsRoleIntro: true,
    maxPages: 2,
    sidebarLimit: 0,
    defaultSections: ["personal", "summary", "experience", "education", "skills", "certifications"],
    sections: makeSectionMap(1),
  },
  "22": {
    seriesId: "22",
    name: seriesName("22"),
    columns: 2,
    atsSafe: false,
    supportsPhoto: true,
    supportsRoleIntro: true,
    maxPages: 3,
    sidebarLimit: 4,
    defaultSections: ["personal", "summary", "experience", "skills", "education", "certifications"],
    sections: makeSectionMap(2),
  },
  "24": {
    seriesId: "24",
    name: seriesName("24"),
    columns: 2,
    atsSafe: false,
    supportsPhoto: true,
    supportsRoleIntro: true,
    maxPages: 3,
    sidebarLimit: 4,
    defaultSections: ["personal", "summary", "experience", "certifications", "skills", "education"],
    sections: makeSectionMap(2),
  },
};

export function getTemplateManifest(seriesId: string): TemplateManifest {
  const key = String(seriesId || "11") as SeriesId;
  return TEMPLATE_MANIFESTS[key] || TEMPLATE_MANIFESTS["11"];
}

export interface ManagedSectionMeta {
  id: string;
  label: string;
  area: SectionArea;
  page: 1 | 2 | 3;
  visible: boolean;
}

/**
 * Lossless reconciliation when switching between templates.
 * Never drops or hides data: if a section sat in sidebar and the target template
 * is single-column (or exceeds sidebar capacity), moves it to main column and reports what moved.
 */
export function reconcileSectionsForTemplate(
  items: ManagedSectionMeta[],
  targetSeriesId: string
): { next: ManagedSectionMeta[]; moved: ManagedSectionMeta[] } {
  const manifest = getTemplateManifest(targetSeriesId);
  const moved: ManagedSectionMeta[] = [];
  let sidebarUsed = 0;

  const next = items.map((item) => {
    if (item.area === "header") return item;
    if (item.area === "sidebar") {
      if (manifest.columns === 1 || sidebarUsed >= manifest.sidebarLimit) {
        const updated: ManagedSectionMeta = { ...item, area: "main" };
        moved.push(updated);
        return updated;
      }
      sidebarUsed += 1;
    }
    return item;
  });

  return { next, moved };
}