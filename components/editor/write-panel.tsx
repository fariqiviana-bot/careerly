"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { pluralize } from "@/lib/utils";
import {
  useStore,
  uid,
  calculateDocScore,
  type Doc,
  type Content,
  type SectionLayoutItem,
} from "@/lib/store";
import { EXTRA_SECTION_CATALOG } from "@/lib/catalog";
import { getTemplateManifest, type SectionArea } from "@/lib/editor/template-manifest";
import { estimateLivePageFit } from "@/lib/editor/page-fit";
import { ContentEditorPanel } from "@/components/studio/content-editor-panel";
import {
  ContactSectionEditor,
  SummarySectionEditor,
  ExperienceSectionEditor,
  EducationSectionEditor,
  SkillsSectionEditor,
  LanguagesSectionEditor,
} from "@/components/editor/section-editors";
import { getBullets } from "@/components/render/series-all";
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Search,
  User,
  FileText,
  Briefcase,
  Sparkles,
  GraduationCap,
  Award,
  MessageSquare,
  FolderKanban,
  Layers,
  Plus,
  Check,
  GripVertical,
  MoreHorizontal,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  ArrowRightLeft,
  ArrowDownToLine,
  Upload,
  Linkedin,
  HeartHandshake,
  BookOpen,
  Trophy,
  Globe,
  Users,
  X,
} from "lucide-react";

export type WriteViewMode = "root" | "sections" | "pages" | "section" | "add" | "custom";

type CustomBlockKind = "list" | "tags" | "text";

interface WriteSectionRow {
  id: string;
  visKey: string;
  defaultTitle: string;
  title: string;
  statusLine: string;
  area: SectionArea;
  page: 1 | 2 | 3;
  hidden: boolean;
  isExtra: boolean;
  extraName?: string;
  openIssues: number;
  ready: boolean;
}

const SECTION_META_PREFIX = "farnavi.editor.secLayout.";

function getSectionIcon(id: string) {
  switch (id) {
    case "personal":
      return User;
    case "summary":
      return FileText;
    case "experience":
      return Briefcase;
    case "skills":
      return Sparkles;
    case "education":
      return GraduationCap;
    case "certifications":
      return Award;
    case "extra:Languages":
      return MessageSquare;
    case "extra:Projects":
      return FolderKanban;
    case "extra:Awards":
      return Trophy;
    case "extra:Volunteering":
      return HeartHandshake;
    case "extra:Publications":
      return BookOpen;
    case "extra:References":
      return Users;
    case "extra:Conferences":
      return Globe;
    default:
      return Layers;
  }
}

function estimateTotalTenure(exp: Content["experience"]): string {
  if (!Array.isArray(exp) || exp.length === 0) return "No roles yet";
  const countLabel = `${exp.length} ${exp.length === 1 ? "role" : "roles"}`;
  let totalMonths = 0;
  const now = new Date();
  const monthsMap: Record<string, number> = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  };
  for (const item of exp) {
    const p = (item.period || "").trim();
    const years = p.match(/(19|20)\d{2}/g);
    if (!years || years.length === 0) continue;
    const startYear = Number(years[0]);
    const isPresent = /present|current|now/i.test(p) || Boolean(item.current);
    const endYear = isPresent ? now.getFullYear() : Number(years[1] || years[0]);
    const monthNames = p.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/g);
    const startM = monthNames?.[0] ? monthsMap[monthNames[0]] : 0;
    const endM = isPresent ? now.getMonth() : (monthNames?.[1] ? monthsMap[monthNames[1]] : 11);
    const diff = (endYear - startYear) * 12 + (endM - startM) + 1;
    if (diff > 0 && diff < 600) totalMonths += diff;
  }
  if (totalMonths <= 0) return countLabel;
  const yrs = Math.floor(totalMonths / 12);
  const mos = totalMonths % 12;
  if (yrs > 0 && mos > 0) return `${countLabel} \u00B7 ${yrs} ${yrs === 1 ? "yr" : "yrs"} ${mos} ${mos === 1 ? "mo" : "mos"}`;
  if (yrs > 0) return `${countLabel} \u00B7 ${yrs} ${yrs === 1 ? "yr" : "yrs"}`;
  return `${countLabel} \u00B7 ${mos} ${mos === 1 ? "mo" : "mos"}`;
}

export function WritePanel({
  doc,
  viewMode,
  onViewModeChange,
  activeSection,
  onSelectSection,
  customLabels,
  onCustomLabelsChange,
  onRequestUpgrade,
  onOpenImport,
  onOpenSage,
  onRunAutoFit,
  onPatchContent,
  keepRolesTogether: keepRolesProp,
  onToggleKeepRolesTogether,
  addSectionSignal = 0,
}: {
  doc: Doc;
  viewMode: WriteViewMode;
  onViewModeChange: (v: WriteViewMode) => void;
  activeSection: string;
  onSelectSection: (s: string) => void;
  customLabels: Record<string, string>;
  onCustomLabelsChange: (next: Record<string, string>) => void;
  onRequestUpgrade: (reason: string) => void;
  onOpenImport: () => void;
  onOpenSage: () => void;
  onRunAutoFit: (targetPages?: 1 | 2 | 3) => void;
  onPatchContent?: (next: Content) => void;
  keepRolesTogether?: boolean;
  onToggleKeepRolesTogether?: () => void;
  addSectionSignal?: number;
}) {
  const { updateDoc, user } = useStore();
  const c = doc.content;
  const sId = String(doc.series || doc.template || "11");
  const manifest = useMemo(() => getTemplateManifest(sId), [sId]);
  const vis = (doc.visibility || {}) as Record<string, boolean>;
  const calc = useMemo(() => calculateDocScore(c), [c]);
  const totalPages = Math.min(manifest.maxPages, Math.max(1, Number(doc.settings?.pageCount) || 1));

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [areaOverrides, setAreaOverrides] = useState<Record<string, SectionArea>>({});
  const [pageOverrides, setPageOverrides] = useState<Record<string, 1 | 2 | 3>>({});
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id?: string; group?: string } | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [keepRolesLocal, setKeepRolesLocal] = useState(true);
  const keepRolesTogether = keepRolesProp ?? keepRolesLocal;
  const toggleKeepRoles = () => { if (onToggleKeepRolesTogether) onToggleKeepRolesTogether(); else setKeepRolesLocal((v) => !v); };
  const [selectedExpRoleId, setSelectedExpRoleId] = useState<string | null>((c.experience || [])[0]?.id ?? null);

  // Custom section builder state (g16)
  const [customName, setCustomName] = useState("");
  const [customKind, setCustomKind] = useState<CustomBlockKind>("list");
  const [customWhere, setCustomWhere] = useState<"main" | "sidebar">("main");

  // Restore saved area/page layout per doc
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`${SECTION_META_PREFIX}${doc.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.areas) setAreaOverrides(parsed.areas);
        if (parsed.pages) setPageOverrides(parsed.pages);
        if (Array.isArray(parsed.order)) setOrderIds(parsed.order);
      }
    } catch {
      // Ignore storage errors
    }
  }, [doc.id]);

  // Persist section layout metadata locally & sync sectionOrder to store
  const persistLayout = (
    nextAreas: Record<string, SectionArea>,
    nextPages: Record<string, 1 | 2 | 3>,
    nextOrder: string[]
  ) => {
    setAreaOverrides(nextAreas);
    setPageOverrides(nextPages);
    setOrderIds(nextOrder);
    try {
      window.localStorage.setItem(
        `${SECTION_META_PREFIX}${doc.id}`,
        JSON.stringify({ areas: nextAreas, pages: nextPages, order: nextOrder })
      );
    } catch {
      // Ignore storage errors
    }
    const mapped: SectionLayoutItem[] = nextOrder
      .filter((id) => id !== "personal")
      .map((id) => ({
        id: id.startsWith("extra:") ? id.slice(6) : id,
        label: customLabels[id] || (id.startsWith("extra:") ? id.slice(6) : id),
        visible: vis[id.startsWith("extra:") ? id : id] !== false,
        column: nextAreas[id] === "sidebar" && manifest.columns === 2 ? "left" : "right",
      }));
    updateDoc(doc.id, { sectionOrder: mapped });
  };

  // External signal to open Add section (e.g., from StudioOutline)
  useEffect(() => {
    if (addSectionSignal > 0) {
      onViewModeChange("add");
    }
  }, [addSectionSignal, onViewModeChange]);

  // Keyboard shortcuts inside Write: Cmd+F focuses search, Cmd+Shift+N opens Add section
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "f" && (viewMode === "root" || viewMode === "sections")) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        onViewModeChange("add");
      } else if (e.key === "Escape") {
        setOpenMenuId(null);
        setRenamingId(null);
        if (viewMode === "custom") onViewModeChange("add");
        else if (viewMode === "add") onViewModeChange("root");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewMode, onViewModeChange]);

  const patchContent = (next: Partial<Content>) => {
    updateDoc(doc.id, { content: { ...c, ...next } });
  };

  const toggleSectionVisibility = (row: WriteSectionRow) => {
    const nextHidden = !row.hidden;
    updateDoc(doc.id, { visibility: { ...vis, [row.visKey]: !nextHidden } });
    toast(nextHidden ? `${row.title} hidden on this version` : `${row.title} shown on page`, {
      action: {
        label: "Undo",
        onClick: () => updateDoc(doc.id, { visibility: { ...vis, [row.visKey]: nextHidden } }),
      },
    });
  };

  const deleteExtraSection = (row: WriteSectionRow) => {
    if (!row.isExtra || !row.extraName) return;
    const prevExtras = [...(c.extras || [])];
    const prevDetails = { ...(c.extraDetails || {}) };
    const name = row.extraName;
    patchContent({ extras: prevExtras.filter((x) => x !== name) });
    if (activeSection === row.id) {
      onSelectSection("personal");
      onViewModeChange("root");
    }
    toast(`${row.title} removed`, {
      duration: 5000,
      action: {
        label: "Undo",
        onClick: () => patchContent({ extras: prevExtras, extraDetails: prevDetails }),
      },
    });
  };

  // Build unified list of all sections (preserving every existing Farnavi section!)
  const rows: WriteSectionRow[] = useMemo(() => {
    const contactDetailsCount = [c.email, c.phone, c.location, c.linkedin, c.website]
      .filter((x) => Boolean(x && x.trim())).length;
    const summaryWords = (c.summary || "").trim().split(/\s+/).filter(Boolean).length;
    const summaryLines = summaryWords > 0 ? Math.max(1, Math.min(4, Math.ceil(summaryWords / 16))) : 0;
    const skillTotal = (c.skills || []).length + (c.technicalSkills || []).length;
    const eduFirst = c.education?.[0];
    const certCount = (c.certifications || []).length;
    const issuesBySec = (sec: string) => calc.issues.filter((i) => i.section === sec).length;

    const resolveArea = (id: string, specKey: string): SectionArea => {
      const ov = areaOverrides[id];
      if (ov) {
        if (ov === "sidebar" && manifest.columns === 1) return "main";
        return ov;
      }
      const spec = manifest.sections[specKey];
      return spec ? spec.defaultArea : "main";
    };

    const resolvePage = (id: string, fallback: 1 | 2 | 3 = 1): 1 | 2 | 3 => {
      const ov = pageOverrides[id];
      if (ov && ov <= totalPages) return ov;
      return fallback <= totalPages ? fallback : 1;
    };

    const base: WriteSectionRow[] = [
      {
        id: "personal",
        visKey: "personal",
        defaultTitle: "Contact",
        title: customLabels["personal"] || "Contact",
        statusLine: `${c.name?.trim() || "Add your name"} \u00B7 ${contactDetailsCount} ${contactDetailsCount === 1 ? "detail" : "details"}`,
        area: "header",
        page: 1,
        hidden: false,
        isExtra: false,
        openIssues: issuesBySec("personal"),
        ready: Boolean(c.name?.trim() && (c.email?.trim() || c.role?.trim())),
      },
      {
        id: "summary",
        visKey: "summary",
        defaultTitle: "Summary",
        title: customLabels["summary"] || "Summary",
        statusLine: summaryLines > 0 ? `${summaryLines} of 3 lines` : "Empty",
        area: resolveArea("summary", "summary"),
        page: resolvePage("summary", 1),
        hidden: vis["summary"] === false,
        isExtra: false,
        openIssues: issuesBySec("summary"),
        ready: summaryWords >= 18,
      },
      {
        id: "experience",
        visKey: "experience",
        defaultTitle: "Experience",
        title: customLabels["experience"] || "Experience",
        statusLine: estimateTotalTenure(c.experience),
        area: resolveArea("experience", "experience"),
        page: resolvePage("experience", 1),
        hidden: vis["experience"] === false,
        isExtra: false,
        openIssues: issuesBySec("experience"),
        ready: (c.experience || []).length > 0,
      },
      {
        id: "skills",
        visKey: "skills",
        defaultTitle: "Skills",
        title: customLabels["skills"] || "Skills",
        statusLine: skillTotal > 0 ? `${skillTotal} ${skillTotal === 1 ? "skill" : "skills"}` : "Empty",
        area: resolveArea("skills", "skills"),
        page: resolvePage("skills", totalPages >= 2 ? 2 : 1),
        hidden: vis["skills"] === false,
        isExtra: false,
        openIssues: issuesBySec("skills"),
        ready: skillTotal >= 3,
      },
      {
        id: "education",
        visKey: "education",
        defaultTitle: "Education",
        title: customLabels["education"] || "Education",
        statusLine: eduFirst
          ? [eduFirst.degree, eduFirst.school].filter(Boolean).join(" \u00B7 ")
          : "Empty",
        area: resolveArea("education", "education"),
        page: resolvePage("education", totalPages >= 2 ? 2 : 1),
        hidden: vis["education"] === false,
        isExtra: false,
        openIssues: issuesBySec("education"),
        ready: (c.education || []).length > 0,
      },
      {
        id: "certifications",
        visKey: "certifications",
        defaultTitle: "Certifications",
        title: customLabels["certifications"] || "Certifications",
        statusLine:
          certCount > 0
            ? `${certCount} ${certCount === 1 ? "credential" : "credentials"}`
            : "Optional \u00B7 Empty",
        area: resolveArea("certifications", "certifications"),
        page: resolvePage("certifications", totalPages >= 2 ? 2 : 1),
        hidden: vis["certifications"] === false,
        isExtra: false,
        openIssues: issuesBySec("certifications"),
        ready: certCount > 0,
      },
    ];

    const extras = (c.extras || []).filter((x) => x !== "Certifications");
    for (const extraName of extras) {
      const id = `extra:${extraName}`;
      const rawText = (c.extraDetails?.[extraName] || "").trim();
      const lines = rawText ? rawText.split("\n").map((l) => l.trim()).filter(Boolean) : [];
      base.push({
        id,
        visKey: id,
        defaultTitle: extraName,
        title: customLabels[id] || extraName,
        statusLine:
          lines.length > 0
            ? extraName === "Languages"
              ? lines.slice(0, 3).join(", ")
              : `${lines.length} ${lines.length === 1 ? "item" : "items"}`
            : "Empty",
        area: resolveArea(id, extraName),
        page: resolvePage(id, totalPages >= 2 ? 2 : 1),
        hidden: vis[id] === false,
        isExtra: true,
        extraName,
        openIssues: 0,
        ready: lines.length > 0,
      });
    }

    if (orderIds.length === 0) return base;
    const byId = new Map(base.map((r) => [r.id, r]));
    const ordered: WriteSectionRow[] = [];
    for (const id of orderIds) {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        byId.delete(id);
      }
    }
    for (const rem of byId.values()) ordered.push(rem);
    return ordered;
  }, [c, calc.issues, areaOverrides, pageOverrides, orderIds, vis, customLabels, manifest, totalPages]);

  // Search filter across sections AND lines/bullets
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const matchedRows = rows.filter(
      (r) => r.title.toLowerCase().includes(q) || r.statusLine.toLowerCase().includes(q)
    );
    const matchedLines: { sectionId: string; sectionTitle: string; text: string }[] = [];
    if ((c.summary || "").toLowerCase().includes(q)) {
      matchedLines.push({ sectionId: "summary", sectionTitle: "Summary", text: c.summary });
    }
    for (const exp of c.experience || []) {
      const bullets = getBullets(exp);
      for (const b of bullets) {
        if (b.toLowerCase().includes(q) || (exp.company || "").toLowerCase().includes(q) || (exp.role || "").toLowerCase().includes(q)) {
          matchedLines.push({
            sectionId: "experience",
            sectionTitle: `${exp.role || "Role"}${exp.company ? ` \u00B7 ${exp.company}` : ""}`,
            text: b,
          });
        }
      }
    }
    for (const sk of [...(c.skills || []), ...(c.technicalSkills || [])]) {
      if (sk.toLowerCase().includes(q)) {
        matchedLines.push({ sectionId: "skills", sectionTitle: "Skills", text: sk });
      }
    }
    return { matchedRows, matchedLines: matchedLines.slice(0, 8) };
  }, [searchQuery, rows, c]);

  // Completion path stats (never a score percentage)
  const visibleCoreRows = rows.filter((r) => !r.hidden);
  const readyCount = visibleCoreRows.filter((r) => r.ready).length;
  const totalStepCount = Math.max(1, visibleCoreRows.length);
  const readyPct = `${Math.round((readyCount / totalStepCount) * 100)}%`;

  const nextAction = useMemo(() => {
    const firstExp = c.experience?.[0];
    if (firstExp) {
      const bullets = getBullets(firstExp);
      const hasMetric = bullets.some((b) => /\d+%|\$\d+|\d+\+/.test(b));
      if (!hasMetric && firstExp.company) {
        return {
          title: `Add a result to ${firstExp.company}`,
          sub: "Next step \u00B7 about 2 min",
          sectionId: "experience",
        };
      }
    }
    const firstIssue = calc.issues[0];
    if (firstIssue) {
      return {
        title: firstIssue.label || calc.nextStep.label,
        sub: "Next step \u00B7 about 2 min",
        sectionId: firstIssue.section || calc.nextStep.section,
      };
    }
    const firstEmpty = visibleCoreRows.find((r) => !r.ready);
    if (firstEmpty) {
      return {
        title: `Complete ${firstEmpty.title}`,
        sub: "Next step \u00B7 about 2 min",
        sectionId: firstEmpty.id,
      };
    }
    return {
      title: "Review checks before export",
      sub: "All key sections ready",
      sectionId: "summary",
    };
  }, [c.experience, calc.issues, calc.nextStep, visibleCoreRows]);

  const openSectionDetail = (secId: string) => {
    onSelectSection(secId);
    onViewModeChange("section");
  };

  // Drag & Drop reorder between groups
  const handleDropOnTarget = (targetId: string | null, targetGroupArea?: SectionArea, targetPage?: 1 | 2 | 3) => {
    if (!dragId || dragId === "personal") {
      setDragId(null);
      setDropTarget(null);
      return;
    }
    const currentOrder = rows.map((r) => r.id);
    const fromIdx = currentOrder.indexOf(dragId);
    if (fromIdx < 0) return;

    const nextOrder = [...currentOrder];
    if (targetId && targetId !== dragId) {
      nextOrder.splice(fromIdx, 1);
      const toIdx = nextOrder.indexOf(targetId);
      nextOrder.splice(toIdx >= 0 ? toIdx : nextOrder.length, 0, dragId);
    }

    const nextAreas = { ...areaOverrides };
    const nextPages = { ...pageOverrides };
    if (targetGroupArea && targetGroupArea !== "header") {
      nextAreas[dragId] = targetGroupArea;
    }
    if (targetPage) {
      nextPages[dragId] = targetPage;
    }

    persistLayout(nextAreas, nextPages, nextOrder);
    setDragId(null);
    setDropTarget(null);
  };

  const moveRowByStep = (id: string, dir: -1 | 1) => {
    if (id === "personal") return;
    const currentOrder = rows.map((r) => r.id);
    const idx = currentOrder.indexOf(id);
    const nextIdx = idx + dir;
    if (idx <= 0 || nextIdx <= 0 || nextIdx >= currentOrder.length) return;
    const nextOrder = [...currentOrder];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(nextIdx, 0, moved);
    persistLayout(areaOverrides, pageOverrides, nextOrder);
  };

  const commitRename = (row: WriteSectionRow) => {
    const clean = renameDraft.trim();
    if (clean && clean !== row.title) {
      onCustomLabelsChange({ ...customLabels, [row.id]: clean });
      toast.success(`Renamed to ${clean}`);
    }
    setRenamingId(null);
  };

  // Add standard section from g15
  const handleAddCatalogSection = (secId: string, secTitle: string, isPro: boolean, previewLines: string[]) => {
    if (isPro && user.plan !== "Pro") {
      onRequestUpgrade(`${secTitle} is a Pro Studio section.`);
      return;
    }
    if (secId === "Certifications") {
      updateDoc(doc.id, { visibility: { ...vis, certifications: true } });
      openSectionDetail("certifications");
      return;
    }
    if (secId === "Experience" || secId === "Education" || secId === "Skills") {
      const key = secId.toLowerCase();
      updateDoc(doc.id, { visibility: { ...vis, [key]: true } });
      openSectionDetail(key);
      return;
    }
    const nextExtras = Array.from(new Set([...(c.extras || []), secId]));
    const nextDetails = {
      ...(c.extraDetails || {}),
      [secId]: c.extraDetails?.[secId] || previewLines.join("\n"),
    };
    patchContent({ extras: nextExtras, extraDetails: nextDetails });
    updateDoc(doc.id, { visibility: { ...vis, [`extra:${secId}`]: true } });
    toast.success(`${secTitle} added to ${manifest.name}`);
    openSectionDetail(`extra:${secId}`);
  };

  // Add custom section from g16
  const handleCreateCustomSection = () => {
    const clean = customName.trim();
    if (!clean) {
      toast.error("Please enter a section name");
      return;
    }
    const sample =
      customKind === "tags"
        ? "Design Tokens, Prototyping, Accessibility"
        : customKind === "text"
          ? "Short paragraph highlighting relevant credentials or achievements."
          : "Key entry \u00B7 Context or metric (2025)";
    const nextExtras = Array.from(new Set([...(c.extras || []), clean]));
    const nextDetails = {
      ...(c.extraDetails || {}),
      [clean]: c.extraDetails?.[clean] || sample,
    };
    const nextCustomMeta = [
      ...(c.customSections || []).filter((x: any) => x?.title !== clean),
      { id: uid(), title: clean, kind: customKind, area: manifest.columns === 2 ? customWhere : "main" },
    ];
    patchContent({
      extras: nextExtras,
      extraDetails: nextDetails,
      customSections: nextCustomMeta,
    });
    const newId = `extra:${clean}`;
    const nextAreas: Record<string, SectionArea> = {
      ...areaOverrides,
      [newId]: manifest.columns === 2 ? customWhere : "main",
    };
    persistLayout(nextAreas, pageOverrides, [...rows.map((r) => r.id), newId]);
    setCustomName("");
    toast.success(`Added ${clean} in ${manifest.name}`);
    openSectionDetail(newId);
  };

  const renderSectionRow = (row: WriteSectionRow, organizer: boolean) => {
    const Icon = getSectionIcon(row.id);
    const isRenaming = renamingId === row.id;
    const menuOpen = openMenuId === row.id;
    const rowIdx = rows.findIndex((r) => r.id === row.id);
    const canMoveUp = row.id !== "personal" && rowIdx > 0 && rows[rowIdx - 1]?.id !== "personal";
    const canMoveDown = row.id !== "personal" && rowIdx >= 0 && rowIdx < rows.length - 1;

    return (
      <div
        key={row.id}
        data-section-row={row.id}
        draggable={organizer && row.id !== "personal"}
        onDragStart={(e) => {
          if (!organizer || row.id === "personal") return;
          setDragId(row.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragOver={(e) => {
          if (!organizer || !dragId || dragId === row.id) return;
          e.preventDefault();
          setDropTarget({ id: row.id });
        }}
        onDrop={(e) => {
          if (!organizer) return;
          e.preventDefault();
          handleDropOnTarget(row.id, row.area, row.page);
        }}
        onDragEnd={() => {
          setDragId(null);
          setDropTarget(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setOpenMenuId(row.id);
        }}
        data-dragging={dragId === row.id ? "true" : "false"}
        data-hidden={row.hidden ? "true" : "false"}
        className="ed-ios-row-wrap"
      >
        {dropTarget?.id === row.id && dragId !== row.id && (
          <div className="ed-drop-slot" aria-hidden="true" />
        )}

        <div className="ed-ios-c">
          {organizer && (
            <span
              className="ed-ios-grip"
              aria-hidden="true"
              title={row.id === "personal" ? "Header stays at top" : "Drag to reorder"}
            >
              <GripVertical strokeWidth={1.7} className="h-3.5 w-3.5" />
            </span>
          )}

          <button
            type="button"
            onClick={() => openSectionDetail(row.id)}
            onKeyDown={(e) => {
              if (row.id !== "personal" && e.altKey && e.key === "ArrowUp") {
                e.preventDefault();
                moveRowByStep(row.id, -1);
              } else if (row.id !== "personal" && e.altKey && e.key === "ArrowDown") {
                e.preventDefault();
                moveRowByStep(row.id, 1);
              }
            }}
            className="ed-ios-row-main"
          >
            <span className="ed-ios-ic">
              <Icon strokeWidth={1.7} className="h-4 w-4" />
            </span>

            <div className="ed-ios-v">
              {isRenaming ? (
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => commitRename(row)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") commitRename(row);
                    if (e.key === "Escape") setRenamingId(null);
                  }}
                  className="ed-ios-rename-in"
                />
              ) : (
                <b>{row.title}</b>
              )}
              <span>{row.statusLine}</span>
            </div>

            {organizer ? (
              row.hidden ? (
                <span className="ed-pill ed-pill-gray">Hidden</span>
              ) : row.openIssues > 0 ? (
                <span className="ed-pill ed-pill-hea">{row.openIssues} to answer</span>
              ) : (
                <span className="ed-pill ed-pill-ok">Ready</span>
              )
            ) : (
              row.openIssues > 0 && <span className="ed-ios-badge">{row.openIssues}</span>
            )}

            <ChevronRight strokeWidth={2} className="ed-ios-chev" />
          </button>

          {row.id !== "personal" && !row.hidden && (
            <div className="flex shrink-0 items-center gap-0.5 pr-1">
              <button
                type="button"
                data-testid={`section-move-up-${row.id}`}
                disabled={!canMoveUp}
                aria-label={`Move ${row.title} up`}
                title={`Move ${row.title} up`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  moveRowByStep(row.id, -1);
                }}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-transparent text-[#5c6b60] transition-colors hover:border-[#dad5cb] hover:bg-[#f1efe9] hover:text-[#1d2a22] disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
              >
                <ChevronUp strokeWidth={2} className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                data-testid={`section-move-down-${row.id}`}
                disabled={!canMoveDown}
                aria-label={`Move ${row.title} down`}
                title={`Move ${row.title} down`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  moveRowByStep(row.id, 1);
                }}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-transparent text-[#5c6b60] transition-colors hover:border-[#dad5cb] hover:bg-[#f1efe9] hover:text-[#1d2a22] disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
              >
                <ChevronDown strokeWidth={2} className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {organizer && row.id !== "personal" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenuId(menuOpen ? null : row.id);
              }}
              aria-label={`More actions for ${row.title}`}
              className="ed-ios-more-btn"
            >
              <MoreHorizontal strokeWidth={1.7} className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Context / More menu (Hide · Rename · Move · Delete with Undo) */}
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpenMenuId(null)} />
            <div role="menu" className="ed-glass-menu ed-row-menu">
              <button
                type="button"
                role="menuitem"
                className="ed-menu-item"
                onClick={() => {
                  setOpenMenuId(null);
                  setRenameDraft(row.title);
                  setRenamingId(row.id);
                }}
              >
                <Pencil strokeWidth={1.7} className="h-3.5 w-3.5" />
                <span>Rename</span>
              </button>

              {row.id !== "personal" && (
                <button
                  type="button"
                  role="menuitem"
                  className="ed-menu-item"
                  onClick={() => {
                    setOpenMenuId(null);
                    toggleSectionVisibility(row);
                  }}
                >
                  {row.hidden ? (
                    <>
                      <Eye strokeWidth={1.7} className="h-3.5 w-3.5" />
                      <span>Show on page</span>
                    </>
                  ) : (
                    <>
                      <EyeOff strokeWidth={1.7} className="h-3.5 w-3.5" />
                      <span>Hide</span>
                    </>
                  )}
                </button>
              )}

              {row.id !== "personal" && manifest.columns === 2 && (
                <button
                  type="button"
                  role="menuitem"
                  className="ed-menu-item"
                  onClick={() => {
                    setOpenMenuId(null);
                    const nextArea: SectionArea = row.area === "sidebar" ? "main" : "sidebar";
                    persistLayout(
                      { ...areaOverrides, [row.id]: nextArea },
                      pageOverrides,
                      rows.map((r) => r.id)
                    );
                    toast.success(`Moved ${row.title} to ${nextArea === "sidebar" ? "side column" : "main column"}`);
                  }}
                >
                  <ArrowRightLeft strokeWidth={1.7} className="h-3.5 w-3.5" />
                  <span>{row.area === "sidebar" ? "Move to main column" : "Move to side column"}</span>
                </button>
              )}

              {row.id !== "personal" && (
                <button
                  type="button"
                  role="menuitem"
                  className="ed-menu-item"
                  onClick={() => {
                    setOpenMenuId(null);
                    const targetP: 1 | 2 = row.page === 1 ? 2 : 1;
                    if (targetP === 2 && totalPages < 2) {
                      updateDoc(doc.id, {
                        settings: { ...(doc.settings || {}), pageCount: 2 } as any,
                      });
                    }
                    persistLayout(
                      areaOverrides,
                      { ...pageOverrides, [row.id]: targetP },
                      rows.map((r) => r.id)
                    );
                    toast.success(`Moved ${row.title} to page ${targetP}`);
                  }}
                >
                  <ArrowDownToLine strokeWidth={1.7} className="h-3.5 w-3.5" />
                  <span>{row.page === 1 ? "Move to page 2" : "Move to page 1"}</span>
                </button>
              )}

              {row.isExtra && (
                <>
                  <div className="ed-menu-sep" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="ed-menu-item ed-menu-danger"
                    onClick={() => {
                      setOpenMenuId(null);
                      deleteExtraSection(row);
                    }}
                  >
                    <Trash2 strokeWidth={1.7} className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  // ============================================================================
  // VIEW: ADD SECTION (g15-add-section)
  // ============================================================================
  if (viewMode === "add") {
    const addedSet = new Set<string>([
      "Experience",
      "Education",
      "Skills",
      ...(vis["certifications"] !== false && (c.certifications || []).length > 0 ? ["Certifications"] : []),
      ...(c.extras || []),
    ]);
    const roleLabel = (c.role || "Your Role").toUpperCase();
    const suggestedIds = ["Projects", "Certifications", "Languages"].filter((id) => !addedSet.has(id)).slice(0, 2);
    const suggestedItems = suggestedIds
      .map((id) => EXTRA_SECTION_CATALOG.find((x) => x.id === id))
      .filter((x): x is (typeof EXTRA_SECTION_CATALOG)[number] => Boolean(x));

    const allList = [
      { id: "Experience", title: "Experience", desc: "", pro: false, previewLines: [] as string[] },
      { id: "Education", title: "Education", desc: "", pro: false, previewLines: [] as string[] },
      { id: "Skills", title: "Skills", desc: "", pro: false, previewLines: [] as string[] },
      ...EXTRA_SECTION_CATALOG.filter((s) => s.id !== "Custom section").map((s) => ({
        id: s.id,
        title: s.id === "Hobbies" ? "Interests" : s.id,
        desc: s.description,
        pro: s.pro,
        previewLines: s.previewLines,
      })),
    ];

    return (
      <div className="ed-ios-view">
        <div className="ed-ios-nav">
          <button type="button" onClick={() => onViewModeChange("root")} className="ed-ios-bk">
            Cancel
          </button>
          <span className="ed-ios-ct">Add section</span>
          <span className="ed-ios-rt-spacer" />
        </div>

        <div className="ed-ios-bd scrollbar-thin">
          {suggestedItems.length > 0 && (
            <>
              <div className="ed-ios-gh">SUGGESTED FOR {roleLabel}</div>
              <div className="ed-ios-g">
                {suggestedItems.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => handleAddCatalogSection(sec.id, sec.title, sec.pro, sec.previewLines)}
                    className="ed-ios-c ed-ios-add-row"
                  >
                    <span className="ed-ios-pc">
                      <Plus strokeWidth={2.5} className="h-3 w-3" />
                    </span>
                    <div className="ed-ios-v">
                      <b>{sec.id}</b>
                      <span>{sec.description}</span>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="ed-ios-gh">
            <span>ALL SECTIONS</span>
            <span className="ed-ios-gh-r">work in every template</span>
          </div>
          <div className="ed-ios-g">
            {allList.map((sec) => {
              const isAdded = addedSet.has(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    if (isAdded) {
                      const target =
                        sec.id === "Experience" || sec.id === "Education" || sec.id === "Skills" || sec.id === "Certifications"
                          ? sec.id.toLowerCase()
                          : `extra:${sec.id}`;
                      openSectionDetail(target);
                    } else {
                      handleAddCatalogSection(sec.id, sec.title, sec.pro, sec.previewLines);
                    }
                  }}
                  className={`ed-ios-c ${isAdded ? "ed-ios-off" : "ed-ios-add-row"}`}
                >
                  {isAdded ? (
                    <span className="ed-ios-rc-on">
                      <Check strokeWidth={2.8} className="h-3 w-3" />
                    </span>
                  ) : (
                    <span className="ed-ios-pc">
                      <Plus strokeWidth={2.5} className="h-3 w-3" />
                    </span>
                  )}
                  <div className="ed-ios-v">
                    <b>{sec.title}</b>
                    {isAdded && <span>Added</span>}
                  </div>
                  {sec.pro && !isAdded && <span className="ed-pill ed-pill-gold">Pass</span>}
                </button>
              );
            })}
          </div>

          <div className="ed-ios-g mt-3">
            <button
              type="button"
              onClick={() => onViewModeChange("custom")}
              className="ed-ios-c ed-ios-add-row"
            >
              <span className="ed-ios-pc">
                <Plus strokeWidth={2.5} className="h-3 w-3" />
              </span>
              <div className="ed-ios-v">
                <b>Custom section</b>
                <span>Name it, pick list, tags or text</span>
              </div>
              <ChevronRight strokeWidth={2} className="ed-ios-chev" />
            </button>
          </div>

          <p className="ed-ios-gf">
            Started with {manifest.name}&rsquo;s {pluralize(manifest.defaultSections.length, "section")}. Anything you add here prints in {manifest.name}&rsquo;s own style
            {manifest.columns === 2 ? "; if the sidebar is full, it goes to the main column." : "."}
          </p>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW: CUSTOM SECTION BUILDER (g16-custom-section)
  // ============================================================================
  if (viewMode === "custom") {
    const previewHeading = (customName.trim() || "Patents").toUpperCase();
    const sidebarCount = rows.filter((r) => !r.hidden && r.area === "sidebar").length;
    const sidebarFull = manifest.columns === 1 || sidebarCount >= manifest.sidebarLimit;

    return (
      <div className="ed-ios-view">
        <div className="ed-ios-nav">
          <button type="button" onClick={() => onViewModeChange("add")} className="ed-ios-bk">
            Cancel
          </button>
          <span className="ed-ios-ct" />
          <button type="button" onClick={handleCreateCustomSection} className="ed-ios-rt font-semibold">
            Add
          </button>
        </div>

        <div className="ed-ios-bd scrollbar-thin">
          <h2 className="ed-ios-lt ed-ios-lt-sm">Custom section</h2>

          <div className="ed-ios-g mt-3">
            <label className="ed-ios-fld">
              <span className="ed-ios-fld-lb">Name</span>
              <input
                type="text"
                autoFocus
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreateCustomSection();
                }}
                placeholder="Patents, Speaking, Board roles\u2026"
                className="ed-ios-fld-in"
              />
            </label>
          </div>

          <div className="ed-ios-gh">WHAT GOES IN IT</div>
          <div className="ed-ios-seg" role="tablist" aria-label="Custom section format">
            {(
              [
                { id: "list", label: "List of items" },
                { id: "tags", label: "Tags" },
                { id: "text", label: "Text" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={customKind === opt.id}
                data-active={customKind === opt.id ? "true" : "false"}
                onClick={() => setCustomKind(opt.id)}
                className="ed-ios-seg-btn"
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="ed-ios-gh">PREVIEW IN {manifest.name.toUpperCase()}</div>
          <div className="ed-ios-pv">
            <b>{previewHeading}</b>
            {customKind === "list" && (
              <div>
                <span className="font-semibold text-[var(--app-ink)]">Adaptive form layout</span> {"\u00B7"} EP 3 912 044
                <br />
                2025 {"\u00B7"} Primary author
              </div>
            )}
            {customKind === "tags" && (
              <div>Design Tokens {"\u00B7"} Prototyping {"\u00B7"} Accessibility</div>
            )}
            {customKind === "text" && (
              <div>Concise statement describing your specialized contribution and outcome.</div>
            )}
          </div>

          <div className="ed-ios-gh">WHERE</div>
          <div className="ed-ios-g">
            <button
              type="button"
              onClick={() => setCustomWhere("main")}
              className="ed-ios-c"
            >
              <div className="ed-ios-v">
                <b>Main column</b>
                {sidebarFull && (
                  <span>
                    {manifest.columns === 1
                      ? `${manifest.name} uses a single main column`
                      : "Chosen for you, the sidebar is full"}
                  </span>
                )}
              </div>
              {customWhere === "main" && (
                <span className="ed-ios-rc-on">
                  <Check strokeWidth={2.8} className="h-3 w-3" />
                </span>
              )}
            </button>
            {manifest.columns === 2 && (
              <button
                type="button"
                onClick={() => setCustomWhere("sidebar")}
                className={`ed-ios-c ${customWhere !== "sidebar" ? "ed-ios-off" : ""}`}
              >
                <div className="ed-ios-v">
                  <b>Sidebar</b>
                </div>
                {customWhere === "sidebar" && (
                  <span className="ed-ios-rc-on">
                    <Check strokeWidth={2.8} className="h-3 w-3" />
                  </span>
                )}
              </button>
            )}
          </div>

          <p className="ed-ios-gf">
            Custom sections use the same three building blocks as built-in ones, so they print well in every template and stay ATS-readable.
          </p>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW: LEVEL 2 SECTION EDITOR (wraps full existing ContentEditorPanel)
  // ============================================================================
  if (viewMode === "section") {
    const activeRow = rows.find((r) => r.id === activeSection) || rows[0];
    const isEmptyExperience = activeSection === "experience" && (c.experience || []).length === 0;
    const inRoleDetail =
      activeSection === "experience" &&
      !isEmptyExperience &&
      Boolean(selectedExpRoleId && (c.experience || []).some((e) => e.id === selectedExpRoleId));

    return (
      <div className="ed-ios-view">
        <div className="ed-ios-nav">
          <button
            type="button"
            onClick={() => {
              if (inRoleDetail) setSelectedExpRoleId(null);
              else onViewModeChange("root");
            }}
            className="ed-ios-bk"
          >
            <ChevronLeft strokeWidth={2.2} className="h-[17px] w-[17px]" />
            <span>{inRoleDetail ? "Experience" : "Write"}</span>
          </button>
          <span className="ed-ios-ct">{inRoleDetail ? "" : activeRow.title}</span>
          <button type="button" onClick={() => onViewModeChange("sections")} className="ed-ios-rt">
            Sections
          </button>
        </div>

        <div className="ed-ios-bd scrollbar-thin">
          {activeSection !== "personal" && activeSection !== "education" && !inRoleDetail && (
            <>
              <h2 className="ed-ios-lt">{activeRow.title}</h2>
              {!isEmptyExperience && <p className="ed-ios-ls">{activeRow.statusLine}</p>}
            </>
          )}

          {isEmptyExperience ? (
            <div className="ed-ios-emp-wrap">
              <div className="ed-ios-emp">
                <div className="ed-ios-emp-ill">
                  <Briefcase strokeWidth={1.7} className="h-8 w-8" />
                </div>
                <b>Where have you worked?</b>
                <span>
                  Start with your latest job. Sage fills the rest from your old resume or LinkedIn if you have one.
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  patchContent({
                    experience: [
                      {
                        id: uid(),
                        role: "",
                        company: "",
                        period: "Jan 2024 \u2013 Present",
                        current: true,
                        bullets: [""],
                        description: "",
                      },
                    ],
                  })
                }
                className="ed-ios-big-btn"
              >
                <Plus strokeWidth={2} className="h-4 w-4" />
                <span>Add your latest job</span>
              </button>

              <div className="ed-ios-g mt-4">
                <button type="button" onClick={onOpenImport} className="ed-ios-c">
                  <span className="ed-ios-ic">
                    <Upload strokeWidth={1.7} className="h-4 w-4" />
                  </span>
                  <div className="ed-ios-v">
                    <b>Import old resume</b>
                    <span>PDF or Word {"\u00B7"} you check every line</span>
                  </div>
                  <ChevronRight strokeWidth={2} className="ed-ios-chev" />
                </button>
                <button type="button" onClick={onOpenImport} className="ed-ios-c">
                  <span className="ed-ios-ic">
                    <Linkedin strokeWidth={1.7} className="h-4 w-4" />
                  </span>
                  <div className="ed-ios-v">
                    <b>Import LinkedIn PDF</b>
                    <span>Profile {"\u203A"} More {"\u203A"} Save to PDF</span>
                  </div>
                  <ChevronRight strokeWidth={2} className="ed-ios-chev" />
                </button>
              </div>

              <div className="ed-ios-gh">NO JOB YET?</div>
              <div className="ed-ios-g">
                {[
                  { label: "Internship or student job", role: "Product Intern", icon: BookOpen },
                  { label: "Volunteering", role: "Volunteer Coordinator", icon: HeartHandshake },
                  { label: "Project or research", role: "Research Assistant", icon: FolderKanban },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() =>
                      patchContent({
                        experience: [
                          {
                            id: uid(),
                            role: opt.role,
                            company: "",
                            period: "2025 \u2013 Present",
                            current: true,
                            bullets: [""],
                            description: "",
                          },
                        ],
                      })
                    }
                    className="ed-ios-c"
                  >
                    <span className="ed-ios-ic">
                      <opt.icon strokeWidth={1.7} className="h-4 w-4" />
                    </span>
                    <div className="ed-ios-v">
                      <b>{opt.label}</b>
                    </div>
                    <ChevronRight strokeWidth={2} className="ed-ios-chev" />
                  </button>
                ))}
              </div>
              <p className="ed-ios-gf">
                All three count as experience. Recruiters for first jobs read them the same way.
              </p>
            </div>
          ) : (
            activeSection === "personal" ? (
              <ContactSectionEditor doc={doc} />
            ) : activeSection === "summary" ? (
              <SummarySectionEditor doc={doc} onPatchContent={onPatchContent} />
            ) : activeSection === "experience" ? (
              <ExperienceSectionEditor doc={doc} onOpenImport={onOpenImport} selectedRoleId={selectedExpRoleId} onSelectRoleId={setSelectedExpRoleId} onPatchContent={onPatchContent} />
            ) : activeSection === "education" ? (
              <EducationSectionEditor doc={doc} />
            ) : activeSection === "skills" ? (
              <SkillsSectionEditor doc={doc} />
            ) : activeSection === "extra:Languages" ? (
              <LanguagesSectionEditor doc={doc} />
            ) : (
              <ContentEditorPanel
                doc={doc}
                activeSection={activeSection}
                onSelectSection={onSelectSection}
                onRequestUpgrade={onRequestUpgrade}
                hideOverviewCard
                isolatedSection
              />
            )
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW: SECTIONS ORGANIZER & PAGES (02-write-sections, 04-write-pages)
  // ============================================================================
  if (viewMode === "sections" || viewMode === "pages") {
    const isPagesMode = viewMode === "pages";
    const headerRows = rows.filter((r) => r.area === "header");
    const visibleBody = rows.filter((r) => r.area !== "header" && !r.hidden);
    const mainRows = visibleBody.filter((r) => r.area === "main");
    const sideRows = visibleBody.filter((r) => r.area === "sidebar");
    const hiddenRows = rows.filter((r) => r.area !== "header" && r.hidden);

    const page1Rows = rows.filter((r) => !r.hidden && (r.area === "header" || r.page === 1));
    const page2Rows = rows.filter((r) => !r.hidden && r.area !== "header" && r.page >= 2);

    return (
      <div className="ed-ios-view">
        <div className="ed-ios-nav">
          <button type="button" onClick={() => onViewModeChange("root")} className="ed-ios-bk">
            <ChevronLeft strokeWidth={2.2} className="h-[17px] w-[17px]" />
            <span>Write</span>
          </button>
          <span className="ed-ios-ct">Sections</span>
          <button type="button" onClick={() => onViewModeChange("root")} className="ed-ios-rt font-semibold">
            Done
          </button>
        </div>

        <div className="ed-ios-bd scrollbar-thin">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="ed-ios-lt">Your resume</h2>
            <span className="app-tnum text-[12px] text-[var(--app-ink-3)]">
              {isPagesMode
                ? `${pluralize(totalPages, "page")} \u00B7 ${pluralize(visibleCoreRows.length, "section")}`
                : `${readyCount} of ${totalStepCount} ready`}
            </span>
          </div>
          <p className="ed-ios-ls">
            {isPagesMode
              ? "Drag a section across a page line to move it."
              : "Open a section to edit. Drag between groups to move it on the page."}
          </p>

          <div className="ed-ios-seg mb-3" role="tablist" aria-label="Section organization mode">
            <button
              type="button"
              role="tab"
              aria-selected={!isPagesMode}
              data-active={!isPagesMode ? "true" : "false"}
              onClick={() => onViewModeChange("sections")}
              className="ed-ios-seg-btn"
            >
              Columns
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isPagesMode}
              data-active={isPagesMode ? "true" : "false"}
              onClick={() => onViewModeChange("pages")}
              className="ed-ios-seg-btn"
            >
              Pages
            </button>
          </div>

          {isPagesMode ? (
            <>
              <div
                className="ed-ios-gh"
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnTarget(null, undefined, 1)}
              >
                PAGE 1
              </div>
              <div className="ed-ios-g">
                {page1Rows.map((r) => renderSectionRow(r, true))}
              </div>

              <div
                className="ed-ios-gh"
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnTarget(null, undefined, 2)}
              >
                PAGE 2
              </div>
              <div className="ed-ios-g">
                {page2Rows.length > 0 ? (
                  page2Rows.map((r) => renderSectionRow(r, true))
                ) : (
                  <div className="ed-ios-empty-drop">Drag a section here to start page 2</div>
                )}
              </div>

              <div className="ed-ios-g mt-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={keepRolesTogether}
                  onClick={toggleKeepRoles}
                  className="ed-ios-c justify-between"
                >
                  <span className="text-[13.5px] font-medium text-[var(--app-ink)]">
                    Keep each role together
                  </span>
                  <i className="ed-switch" data-on={keepRolesTogether ? "true" : "false"} aria-hidden="true" />
                </button>
              </div>

              {(() => {
                const liveFit = estimateLivePageFit(
                  c,
                  sId,
                  String(doc.settings?.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4",
                  totalPages as 1 | 2 | 3
                );
                const cut = liveFit.sageCutSuggestion;
                const applySageCut = () => {
                  if (cut) {
                    const prevContent = c;
                    const nextExp = (c.experience || []).map((e) => {
                      if (e.id !== cut.roleId) return e;
                      const bl = getBullets(e);
                      const trimmed = bl.slice(0, Math.max(1, bl.length - cut.bulletCountToHide));
                      return {
                        ...e,
                        bullets: trimmed,
                        description: trimmed.map((b) => `\u2022 ${b}`).join("\n"),
                      };
                    });
                    const merged = { ...c, experience: nextExp };
                    if (onPatchContent) onPatchContent(merged);
                    else updateDoc(doc.id, { content: merged });
                    toast(`Hid ${cut.bulletCountToHide} oldest ${cut.bulletCountToHide === 1 ? "line" : "lines"} at ${cut.company}`, {
                      duration: 6000,
                      action: {
                        label: "Undo",
                        onClick: () => updateDoc(doc.id, { content: prevContent }),
                      },
                    });
                  }
                  onRunAutoFit(1);
                };

                return (
                  <div className="ed-sage-card mt-3">
                    <div className="ed-sage-head">
                      <Sparkles strokeWidth={1.7} className="h-3.5 w-3.5" />
                      <span>Sage suggests</span>
                    </div>
                    <p className="ed-sage-copy">
                      {cut
                        ? cut.text
                        : "To fit 1 page: use compact spacing while keeping body text at 10 pt."}
                    </p>
                    <div className="ed-sage-acts">
                      <button type="button" onClick={applySageCut} className="ed-sage-pill">
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateDoc(doc.id, {
                            settings: { ...(doc.settings || {}), pageCount: 2 } as any,
                          });
                          onViewModeChange("root");
                        }}
                        className="ed-sage-pill"
                      >
                        Keep 2 pages
                      </button>
                    </div>
                  </div>
                );
              })()}
            </>
          ) : (
            <>
              <div className="ed-ios-gh">HEADER</div>
              <div className="ed-ios-g">{headerRows.map((r) => renderSectionRow(r, true))}</div>

              <div
                className="ed-ios-gh"
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnTarget(null, "main")}
              >
                <span>MAIN COLUMN</span>
                <span className="ed-ios-gh-r">page 1</span>
              </div>
              <div className="ed-ios-g">{mainRows.map((r) => renderSectionRow(r, true))}</div>

              {manifest.columns === 2 && (
                <>
                  <div
                    className="ed-ios-gh"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropOnTarget(null, "sidebar")}
                  >
                    <span>SIDE COLUMN</span>
                    <span className="ed-ios-gh-r">page 1</span>
                  </div>
                  <div className="ed-ios-g">
                    {sideRows.length > 0 ? (
                      sideRows.map((r) => renderSectionRow(r, true))
                    ) : (
                      <div className="ed-ios-empty-drop">Drag a section here for the sidebar</div>
                    )}
                  </div>
                </>
              )}

              <div className="ed-ios-gh">NOT ON THE PAGE</div>
              <div className="ed-ios-g">
                {hiddenRows.map((r) => renderSectionRow(r, true))}
                <button
                  type="button"
                  onClick={() => onViewModeChange("add")}
                  className="ed-ios-c ed-ios-add-row"
                >
                  <span className="ed-ios-pc">
                    <Plus strokeWidth={2.5} className="h-3 w-3" />
                  </span>
                  <span className="flex-1 text-left font-medium">Add section</span>
                  <span className="ed-kbd">{"\u2318\u21E7N"}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW: WRITE ROOT (01-write-root)
  // ============================================================================
  const headerRows = rows.filter((r) => r.area === "header");
  const visibleBody = rows.filter((r) => r.area !== "header" && !r.hidden);
  const mainRows = visibleBody.filter((r) => r.area === "main");
  const sideRows = visibleBody.filter((r) => r.area === "sidebar");
  const hiddenRows = rows.filter((r) => r.area !== "header" && r.hidden);

  return (
    <div className="ed-ios-view">
      <div className="ed-ios-nav">
        <span className="ed-ios-rt-spacer" />
        <button type="button" onClick={() => onViewModeChange("sections")} className="ed-ios-rt">
          Edit
        </button>
      </div>

      <div className="ed-ios-bd scrollbar-thin">
        <h2 className="ed-ios-lt">Write</h2>

        {/* Search sections and lines (Cmd+F) */}
        <div className="ed-ios-srch">
          <Search strokeWidth={1.7} className="h-[15px] w-[15px] shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search sections and lines"
            aria-label="Search sections and lines"
            className="ed-ios-srch-in"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="ed-ios-srch-clear"
            >
              <X strokeWidth={2} className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="ed-kbd">{"\u2318F"}</span>
          )}
        </div>

        {/* Live Search Results */}
        {searchResults ? (
          <div className="mt-3 space-y-3">
            {searchResults.matchedRows.length > 0 && (
              <>
                <div className="ed-ios-gh">SECTIONS</div>
                <div className="ed-ios-g">
                  {searchResults.matchedRows.map((r) => renderSectionRow(r, false))}
                </div>
              </>
            )}
            {searchResults.matchedLines.length > 0 && (
              <>
                <div className="ed-ios-gh">MATCHING LINES</div>
                <div className="ed-ios-g">
                  {searchResults.matchedLines.map((m, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => openSectionDetail(m.sectionId)}
                      className="ed-ios-c"
                    >
                      <div className="ed-ios-v">
                        <b>{m.sectionTitle}</b>
                        <span className="truncate">{m.text}</span>
                      </div>
                      <ChevronRight strokeWidth={2} className="ed-ios-chev" />
                    </button>
                  ))}
                </div>
              </>
            )}
            {searchResults.matchedRows.length === 0 && searchResults.matchedLines.length === 0 && (
              <p className="ed-ios-gf">No sections or lines match &ldquo;{searchQuery}&rdquo;.</p>
            )}
          </div>
        ) : (
          <>
            {/* Completion Path Hero Card (Never a score percentage) */}
            <div className="ed-ios-hero">
              <div
                className="ed-ios-prog"
                style={{ "--ed-prog-pct": readyPct } as React.CSSProperties}
                aria-hidden="true"
              >
                <i className="app-tnum">
                  {readyCount}/{totalStepCount}
                </i>
              </div>
              <div className="min-w-0 flex-1">
                <b className="truncate">{nextAction.title}</b>
                <span>{nextAction.sub}</span>
              </div>
              <button
                type="button"
                onClick={() => openSectionDetail(nextAction.sectionId)}
                className="ed-ios-go"
              >
                Go
              </button>
            </div>

            <div className="ed-ios-gh">HEADER</div>
            <div className="ed-ios-g">{headerRows.map((r) => renderSectionRow(r, false))}</div>

            <div className="ed-ios-gh">MAIN COLUMN</div>
            <div className="ed-ios-g">{mainRows.map((r) => renderSectionRow(r, false))}</div>

            {manifest.columns === 2 && sideRows.length > 0 && (
              <>
                <div className="ed-ios-gh">SIDE COLUMN</div>
                <div className="ed-ios-g">{sideRows.map((r) => renderSectionRow(r, false))}</div>
              </>
            )}

            <div className="ed-ios-gh">HIDDEN ON THIS VERSION</div>
            <div className="ed-ios-g">
              {hiddenRows.map((r) => renderSectionRow(r, false))}
              <button
                type="button"
                onClick={() => onViewModeChange("add")}
                className="ed-ios-c ed-ios-add-row"
              >
                <span className="ed-ios-pc">
                  <Plus strokeWidth={2.5} className="h-3 w-3" />
                </span>
                <span className="flex-1 text-left font-medium">Add section</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}